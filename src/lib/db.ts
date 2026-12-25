import Dexie, { type Table } from 'dexie';
import curriculum from '../data/curriculum.json';
import { getBuiltInVocab, isBuiltInVocabId } from '../data/enVocabBank';
import type {
  AppSettings,
  DailyLearningPlan,
  ErrorLogEntry,
  GrammarLesson,
  LanguageCode,
  LanguageProgressSummary,
  LearningLevel,
  LearningSession,
  SkillKey,
  SpeakingSessionRecord,
  TeamMemberSnapshot,
  UserAccount,
  UserProfile,
  VocabItem,
  VocabReview,
  WritingSubmission,
} from '../types';
import { getActiveUser, getDbNameForUser } from './users';

export function nowIso(): string {
  return new Date().toISOString();
}

export function toDateKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function makeDedupeKey(lang: LanguageCode, term: string): string {
  return `${lang}:${term.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

export function normalizeSentenceKey(sentence: string): string {
  return sentence
    .trim()
    .toLowerCase()
    .replace(/[.?!。！？,;，；]+$/g, '')
    .replace(/\s+/g, ' ');
}

export function computeSm2(
  prev: { repetitions: number; interval_days: number; ease_factor: number },
  quality: number,
  now = new Date()
) {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let reps = prev.repetitions;
  let interval = prev.interval_days;
  let ef = prev.ease_factor;

  if (q < 3) {
    reps = 0;
    interval = 1;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 6;
    else interval = Math.max(1, Math.round(interval * ef));
    reps += 1;
  }

  ef = Math.max(1.3, Number((ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)));
  const nextDate = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);
  const status: 'new' | 'learning' | 'mastered' =
    reps >= 3 && interval >= 6 ? 'mastered' : 'learning';

  return {
    repetitions: reps,
    interval_days: interval,
    ease_factor: ef,
    next_review_at: nextDate.toISOString(),
    last_reviewed_at: now.toISOString(),
    status,
  };
}

export function isDue(isoDate: string, now = new Date()): boolean {
  return new Date(isoDate).getTime() <= now.getTime();
}

export class TutorDB extends Dexie {
  user_profile!: Table<UserProfile, string>;
  learning_levels!: Table<LearningLevel, string>;
  vocabulary!: Table<VocabItem, string>;
  vocabulary_review!: Table<VocabReview, string>;
  grammar_lessons!: Table<GrammarLesson, string>;
  learning_sessions!: Table<LearningSession, string>;
  speaking_history!: Table<SpeakingSessionRecord, string>;
  writing_history!: Table<WritingSubmission, string>;
  error_log!: Table<ErrorLogEntry, string>;
  daily_learning_plan!: Table<DailyLearningPlan, string>;
  app_settings!: Table<AppSettings, string>;

  constructor(dbName: string) {
    super(dbName);
    this.version(1).stores({
      user_profile: 'id, updated_at',
      learning_levels: 'id, language, skill, [language+skill]',
      vocabulary: 'id, &dedupe_key, language, level, topic, is_hard, is_custom, created_at',
      vocabulary_review: 'id, &vocabulary_id, language, status, next_review_at',
      grammar_lessons: 'id, language, level, status, [language+order_index]',
      learning_sessions: 'id, date_key, language, skill, created_at',
      speaking_history: 'id, language, mode, created_at',
      writing_history: 'id, language, prompt_id, created_at',
      error_log: 'id, language, skill, resolved, next_review_at, occurrences',
      daily_learning_plan: 'date_key, updated_at',
      app_settings: 'id',
    });
  }
}

const dbCache = new Map<string, TutorDB>();

export function getDBForUser(userId: string): TutorDB {
  const name = getDbNameForUser(userId);
  let inst = dbCache.get(name);
  if (!inst) {
    inst = new TutorDB(name);
    dbCache.set(name, inst);
  }
  return inst;
}

export function getActiveDB(): TutorDB {
  return getDBForUser(getActiveUser().id);
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'singleton',
  daily_plan_config: { en_minutes: 20, zh_minutes: 10 },
  default_correction_mode: 'balanced',
  auto_timer_enabled: true,
  ai_proxy_enabled: false,
  ai_proxy_path: '/api/ai-tutor',
  ai_proxy_daily_limit: 20,
  ai_proxy_cost_ack: false,
  voice: {
    expressive_mode: true,
    en_voice_name: '',
    zh_voice_name: '',
    default_rate: 0.96,
    cloud_tts_enabled: false,
    cloud_tts_voice: 'nova',
  },
  team_code: '',
  auto_cloud_sync: true,
  updated_at: nowIso(),
};

export async function ensureSeeded(db: TutorDB = getActiveDB(), account?: UserAccount): Promise<void> {
  const ts = nowIso();
  const user = account ?? getActiveUser();

  const existingProfile = await db.user_profile.get('learner-primary');
  if (!existingProfile) {
    await db.user_profile.put({
      id: 'learner-primary',
      display_name: user.name,
      role: user.role,
      native_language: 'vi',
      daily_target_minutes: 30,
      created_at: ts,
      updated_at: ts,
    });
  }

  const existingSettings = await db.app_settings.get('singleton');
  if (!existingSettings) {
    await db.app_settings.put({
      ...DEFAULT_SETTINGS,
      team_code: user.team_code || '',
      updated_at: ts,
    });
  } else if (!existingSettings.voice || existingSettings.auto_timer_enabled === undefined) {
    await db.app_settings.put({
      ...DEFAULT_SETTINGS,
      ...existingSettings,
      voice: { ...DEFAULT_SETTINGS.voice, ...(existingSettings.voice || {}) },
      updated_at: ts,
    });
  }

  const levelsCount = await db.learning_levels.count();
  if (levelsCount === 0) {
    const enSkills: SkillKey[] = ['vocabulary', 'grammar', 'listening', 'speaking', 'writing', 'reading'];
    const zhSkills: SkillKey[] = ['pronunciation', 'vocabulary', 'grammar', 'listening', 'speaking', 'writing', 'reading'];
    await db.learning_levels.bulkPut([
      ...enSkills.map((skill) => ({
        id: `en-${skill}`,
        language: 'en' as const,
        skill,
        level: 'A1',
        updated_at: ts,
      })),
      ...zhSkills.map((skill) => ({
        id: `zh-${skill}`,
        language: 'zh' as const,
        skill,
        level: 'HSK1',
        updated_at: ts,
      })),
    ]);
  }

  const gramCount = await db.grammar_lessons.count();
  if (gramCount === 0) {
    const allGrammar = [
      ...(curriculum.enGrammar as GrammarLesson[]),
      ...(curriculum.zhGrammar as GrammarLesson[]),
    ].map((g) => ({
      ...g,
      status: 'not_started' as const,
      best_score: 0,
    }));
    await db.grammar_lessons.bulkPut(allGrammar);
  }
}

/**
 * Returns the full built-in curriculum vocabulary (CEFR A1-C2 English + HSK Chinese)
 * merged with user custom words and user flags (e.g. is_hard) stored in IndexedDB.
 */
export async function getMergedVocabulary(db: TutorDB = getActiveDB()): Promise<VocabItem[]> {
  const stored = await db.vocabulary.toArray();
  const builtIn = getBuiltInVocab();

  if (stored.length === 0) {
    return builtIn;
  }

  const byId = new Map<string, VocabItem>();
  const byDedupe = new Map<string, VocabItem>();
  for (const row of stored) {
    byId.set(row.id, row);
    const key = row.dedupe_key || makeDedupeKey(row.language, row.term);
    byDedupe.set(key, row);
  }

  const matchedStoredIds = new Set<string>();
  const mergedBuiltIn = builtIn.map((item) => {
    const key = item.dedupe_key || makeDedupeKey(item.language, item.term);
    const override = byId.get(item.id) ?? byDedupe.get(key);
    if (!override) return item;
    matchedStoredIds.add(override.id);
    if (override.is_hard) {
      return { ...item, is_hard: true };
    }
    return item;
  });

  const customItems = stored.filter(
    (row) => !matchedStoredIds.has(row.id) && !isBuiltInVocabId(row.id)
  );

  return customItems.length > 0 ? [...customItems, ...mergedBuiltIn] : mergedBuiltIn;
}

export async function getOrCreateDailyPlan(dateKey = toDateKey(), db: TutorDB = getActiveDB()): Promise<DailyLearningPlan> {
  const existing = await db.daily_learning_plan.get(dateKey);
  if (existing) return existing;

  const settings = (await db.app_settings.get('singleton')) ?? DEFAULT_SETTINGS;
  const enMin = settings.daily_plan_config.en_minutes;
  const zhMin = settings.daily_plan_config.zh_minutes;

  const plan: DailyLearningPlan = {
    date_key: dateKey,
    tasks: [
      { id: 't-en-vocab', language: 'en', skill: 'vocabulary', title: 'Ôn 8 từ vựng Tiếng Anh bằng SRS', minutes: Math.max(3, Math.round(enMin * 0.2)), completed: false },
      { id: 't-en-gram', language: 'en', skill: 'grammar', title: 'Học & làm bài tập 1 điểm ngữ pháp Anh', minutes: Math.max(4, Math.round(enMin * 0.25)), completed: false },
      { id: 't-en-listen', language: 'en', skill: 'listening', title: 'Luyện Nghe tiếng Anh công sở', minutes: Math.max(4, Math.round(enMin * 0.25)), completed: false },
      { id: 't-en-speak', language: 'en', skill: 'speaking', title: 'Luyện Nói Tiếng Anh cùng AI Tutor / Offline', minutes: Math.max(4, Math.round(enMin * 0.3)), completed: false },
      { id: 't-zh-pinyin', language: 'zh', skill: 'pronunciation', title: 'Luyện 4 thanh điệu & Pinyin cơ bản', minutes: Math.max(2, Math.round(zhMin * 0.3)), completed: false },
      { id: 't-zh-vocab', language: 'zh', skill: 'vocabulary', title: 'Ôn 5 từ Tiếng Trung HSK + nghĩa', minutes: Math.max(3, Math.round(zhMin * 0.4)), completed: false },
      { id: 't-zh-write', language: 'zh', skill: 'writing', title: 'Tập viết 1 chữ Hán & đặt câu ngắn', minutes: Math.max(2, Math.round(zhMin * 0.3)), completed: false },
    ],
    updated_at: nowIso(),
  };

  await db.daily_learning_plan.put(plan);
  return plan;
}

export async function toggleDailyTask(
  dateKey: string,
  taskId: string,
  db: TutorDB = getActiveDB()
): Promise<boolean> {
  const plan = await db.daily_learning_plan.get(dateKey);
  if (!plan) return false;
  const task = plan.tasks.find((t) => t.id === taskId);
  if (!task) return false;

  task.completed = !task.completed;
  plan.updated_at = nowIso();
  await db.daily_learning_plan.put(plan);

  if (task.completed) {
    await logStudySession(
      {
        language: task.language,
        skill: task.skill,
        duration_minutes: task.minutes,
        note: `Hoàn thành nhiệm vụ: ${task.title}`,
        date_key: dateKey,
      },
      db
    );
  }
  return task.completed;
}

export async function logStudySession(
  input: {
    language: LanguageCode;
    skill: SkillKey | 'general';
    duration_minutes: number;
    note?: string;
    date_key?: string;
  },
  db: TutorDB = getActiveDB()
): Promise<LearningSession | null> {
  const minutes = Math.floor(input.duration_minutes);
  if (minutes < 1) return null;

  const session: LearningSession = {
    id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date_key: input.date_key ?? toDateKey(),
    language: input.language,
    skill: input.skill,
    duration_minutes: minutes,
    note: input.note,
    created_at: nowIso(),
  };
  await db.learning_sessions.put(session);
  return session;
}

export async function logWeaknessError(
  input: {
    language: LanguageCode;
    skill: SkillKey;
    category: string;
    original_sentence: string;
    corrected_sentence: string;
    explanation_vi: string;
  },
  db: TutorDB = getActiveDB()
): Promise<ErrorLogEntry> {
  const ts = nowIso();
  const normOrig = normalizeSentenceKey(input.original_sentence);
  const existingAll = await db.error_log.where('language').equals(input.language).toArray();
  const match = existingAll.find((e) => normalizeSentenceKey(e.original_sentence) === normOrig);

  if (match) {
    const updated: ErrorLogEntry = {
      ...match,
      // Prefer substantive grammar/vocab fix over spelling-only fix
      corrected_sentence:
        input.category !== 'Spelling' || match.category === 'Spelling'
          ? input.corrected_sentence
          : match.corrected_sentence,
      explanation_vi:
        input.category !== 'Spelling' || match.category === 'Spelling'
          ? input.explanation_vi
          : match.explanation_vi,
      category: input.category !== 'Spelling' ? input.category : match.category,
      occurrences: match.occurrences + 1,
      resolved: false,
      next_review_at: ts,
      updated_at: ts,
    };
    await db.error_log.put(updated);
    return updated;
  }

  const entry: ErrorLogEntry = {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    language: input.language,
    skill: input.skill,
    category: input.category,
    original_sentence: input.original_sentence.trim(),
    corrected_sentence: input.corrected_sentence.trim(),
    explanation_vi: input.explanation_vi.trim(),
    occurrences: 1,
    resolved: false,
    repetitions: 0,
    interval_days: 1,
    ease_factor: 2.5,
    next_review_at: ts,
    created_at: ts,
    updated_at: ts,
  };
  await db.error_log.put(entry);
  return entry;
}

export function computeStreak(dateKeys: string[]): number {
  const set = new Set(dateKeys);
  if (set.size === 0) return 0;
  let streak = 0;
  const cursor = new Date();
  // Allow streak to start from today or yesterday
  if (!set.has(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (set.has(toDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export async function computeLanguageProgress(
  language: LanguageCode,
  db: TutorDB = getActiveDB()
): Promise<LanguageProgressSummary> {
  const [sessions, reviews, grammar, errors] = await Promise.all([
    db.learning_sessions.where('language').equals(language).toArray(),
    db.vocabulary_review.where('language').equals(language).toArray(),
    db.grammar_lessons.where('language').equals(language).toArray(),
    db.error_log.where('language').equals(language).toArray(),
  ]);

  const todayKey = toDateKey();
  const weekCutoff = new Date();
  weekCutoff.setDate(weekCutoff.getDate() - 6);
  const weekCutoffKey = toDateKey(weekCutoff);

  const byDate = new Map<string, number>();
  const bySkill: Record<string, number> = {};
  let totalMinutes = 0;
  let todayMinutes = 0;
  let weekMinutes = 0;

  for (const s of sessions) {
    totalMinutes += s.duration_minutes;
    byDate.set(s.date_key, (byDate.get(s.date_key) ?? 0) + s.duration_minutes);
    bySkill[s.skill] = (bySkill[s.skill] ?? 0) + s.duration_minutes;
    if (s.date_key === todayKey) todayMinutes += s.duration_minutes;
    if (s.date_key >= weekCutoffKey) weekMinutes += s.duration_minutes;
  }

  let daysOver20 = 0;
  let daysOver10 = 0;
  for (const mins of byDate.values()) {
    if (mins >= 20) daysOver20 += 1;
    if (mins >= 10) daysOver10 += 1;
  }

  return {
    language,
    total_minutes: totalMinutes,
    today_minutes: todayMinutes,
    week_minutes: weekMinutes,
    sessions_count: sessions.length,
    streak_days: computeStreak(Array.from(byDate.keys())),
    days_over_20_min: daysOver20,
    days_over_10_min: daysOver10,
    vocab_learned: reviews.filter((r) => r.status !== 'new').length,
    vocab_mastered: reviews.filter((r) => r.status === 'mastered').length,
    grammar_mastered: grammar.filter((g) => g.status === 'mastered').length,
    errors_open: errors.filter((e) => !e.resolved).length,
    errors_resolved: errors.filter((e) => e.resolved).length,
    by_skill: bySkill,
  };
}

const BACKUP_TABLES = [
  'user_profile',
  'learning_levels',
  'vocabulary',
  'vocabulary_review',
  'grammar_lessons',
  'learning_sessions',
  'speaking_history',
  'writing_history',
  'error_log',
  'daily_learning_plan',
  'app_settings',
] as const;

export interface BackupPayload {
  schema_version: number;
  exported_at: string;
  user_id?: string;
  tables: Record<string, unknown[]>;
}

export async function exportBackup(db: TutorDB = getActiveDB()): Promise<BackupPayload> {
  const tables: Record<string, unknown[]> = {};
  for (const name of BACKUP_TABLES) {
    if (name === 'vocabulary') {
      const rows = (await db.vocabulary.toArray()).filter(
        (v) => v.is_custom || v.is_hard || !isBuiltInVocabId(v.id)
      );
      tables[name] = rows;
    } else if (name === 'vocabulary_review') {
      const rows = (await db.vocabulary_review.toArray()).filter(
        (r) => r.status !== 'new' || r.repetitions > 0 || Boolean(r.last_reviewed_at)
      );
      tables[name] = rows;
    } else {
      tables[name] = await db.table(name).toArray();
    }
  }
  return {
    schema_version: 2,
    exported_at: nowIso(),
    user_id: getActiveUser().id,
    tables,
  };
}

export async function importBackup(
  payload: unknown,
  db: TutorDB = getActiveDB()
): Promise<{ ok: boolean; error?: string }> {
  if (!payload || typeof payload !== 'object' || !('tables' in payload)) {
    return { ok: false, error: 'File sao lưu không đúng định dạng JSON hợp lệ.' };
  }
  const data = payload as BackupPayload;
  try {
    await db.transaction('rw', BACKUP_TABLES.map((t) => db.table(t)), async () => {
      for (const name of BACKUP_TABLES) {
        const rows = data.tables?.[name];
        if (Array.isArray(rows)) {
          await db.table(name).clear();
          if (rows.length > 0) {
            await db.table(name).bulkPut(rows);
          }
        }
      }
    });
    await ensureSeeded(db);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `Lỗi khôi phục dữ liệu: ${String(err)}` };
  }
}

export async function buildTeamSnapshotForUser(
  account: UserAccount,
  source: 'cloud' | 'local' = 'local'
): Promise<TeamMemberSnapshot> {
  const db = getDBForUser(account.id);
  await ensureSeeded(db, account);
  const [enProg, zhProg, levels, mergedVocab] = await Promise.all([
    computeLanguageProgress('en', db),
    computeLanguageProgress('zh', db),
    db.learning_levels.toArray(),
    getMergedVocabulary(db),
  ]);

  const enLevel = levels.find((l) => l.language === 'en' && l.skill === 'speaking')?.level ?? 'A1';
  const zhLevel = levels.find((l) => l.language === 'zh' && l.skill === 'speaking')?.level ?? 'HSK1';

  return {
    user_id: account.id,
    name: account.name,
    role: account.role,
    color: account.color,
    team_code: account.team_code || 'LOCAL',
    today_minutes: enProg.today_minutes + zhProg.today_minutes,
    week_minutes: enProg.week_minutes + zhProg.week_minutes,
    total_minutes: enProg.total_minutes + zhProg.total_minutes,
    streak_days: Math.max(enProg.streak_days, zhProg.streak_days),
    en_level: enLevel,
    zh_level: zhLevel,
    vocab_mastered: enProg.vocab_mastered + zhProg.vocab_mastered,
    vocab_total: mergedVocab.length,
    errors_resolved: enProg.errors_resolved + zhProg.errors_resolved,
    errors_open: enProg.errors_open + zhProg.errors_open,
    sessions_count: enProg.sessions_count + zhProg.sessions_count,
    updated_at: nowIso(),
    source,
  };
}
