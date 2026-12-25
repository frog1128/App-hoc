export type LanguageCode = 'en' | 'zh';

export type RouteId =
  | 'dashboard'
  | 'english'
  | 'chinese'
  | 'vocabulary'
  | 'grammar'
  | 'listening'
  | 'speaking'
  | 'writing'
  | 'reading'
  | 'weakness'
  | 'progress'
  | 'team'
  | 'settings';

export type SkillKey =
  | 'vocabulary'
  | 'grammar'
  | 'listening'
  | 'speaking'
  | 'writing'
  | 'reading'
  | 'pronunciation';

export type CorrectionMode = 'strict' | 'balanced' | 'fluency';

export interface UserAccount {
  id: string;
  name: string;
  role: string;
  color: string;
  pin?: string;
  team_code?: string;
  created_at: string;
  last_synced_at?: string;
}

export interface TeamMemberSnapshot {
  user_id: string;
  name: string;
  role: string;
  color: string;
  team_code: string;
  today_minutes: number;
  week_minutes: number;
  total_minutes: number;
  streak_days: number;
  en_level: string;
  zh_level: string;
  vocab_mastered: number;
  vocab_total: number;
  errors_resolved: number;
  errors_open: number;
  sessions_count: number;
  updated_at: string;
  source: 'cloud' | 'local';
}

export interface UserProfile {
  id: string;
  display_name: string;
  role?: string;
  native_language: string;
  daily_target_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface LearningLevel {
  id: string;
  language: LanguageCode;
  skill: SkillKey;
  level: string;
  updated_at: string;
}

export interface VocabItem {
  id: string;
  dedupe_key?: string;
  language: LanguageCode;
  term: string;
  pronunciation?: string;
  tone_pattern?: string;
  meaning_vi: string;
  word_type?: string;
  example_sentence: string;
  example_pinyin?: string;
  example_translation_vi: string;
  collocations?: string[];
  synonyms?: string[];
  antonyms?: string[];
  common_mistake_vi?: string;
  level: string;
  topic: string;
  is_hard?: boolean;
  is_custom?: boolean;
  created_at?: string;
}

export interface VocabReview {
  id: string;
  vocabulary_id: string;
  language: LanguageCode;
  status: 'new' | 'learning' | 'mastered';
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  next_review_at: string;
  last_reviewed_at?: string;
}

export interface GrammarQuestion {
  id?: string;
  type?: string;
  prompt?: string;
  question?: string;
  options: string[];
  answer: string;
  explanation_vi: string;
}

export interface GrammarLesson {
  id: string;
  language: LanguageCode;
  level: string;
  order_index: number;
  title: string;
  summary_vi: string;
  theory_vi: string;
  structure?: string;
  usage_vi?: string[];
  examples: Array<{ target: string; pinyin?: string; translation_vi: string }>;
  comparisons?: Array<{
    confused_with: string;
    difference_vi: string;
    wrong_example: string;
    right_example: string;
  }>;
  exercises: GrammarQuestion[];
  test_questions: GrammarQuestion[];
  status?: 'not_started' | 'in_progress' | 'mastered';
  best_score?: number;
}

export interface ListeningExercise {
  id: string;
  language: LanguageCode;
  level: string;
  topic: string;
  subtype: string;
  title: string;
  audio_script: string;
  pinyin_script?: string;
  translation_vi: string;
  blank_sentence?: string;
  blank_answer?: string;
  questions?: GrammarQuestion[];
  summary_keywords?: string[];
}

export interface ReadingPassage {
  id: string;
  language: LanguageCode;
  level: string;
  topic: string;
  title: string;
  paragraphs: Array<{ text: string; pinyin?: string; translation_vi: string }>;
  key_vocab: Array<{ term: string; pronunciation?: string; meaning_vi: string }>;
  questions: GrammarQuestion[];
}

export interface WritingPrompt {
  id: string;
  language: LanguageCode;
  level: string;
  writing_type: string;
  title: string;
  instruction_vi: string;
  source_prompt?: string;
  scrambled_words?: string[];
  sample_answer: string;
  sample_pinyin?: string;
  key_phrases?: string[];
}

export interface SpeakingDrill {
  id: string;
  language: LanguageCode;
  level: string;
  drill_type: 'shadowing' | 'short_dialogue' | 'rapid_response';
  title: string;
  scenario_vi: string;
  lines: Array<{
    speaker: string;
    text: string;
    pinyin?: string;
    translation_vi: string;
    hint_vi?: string;
  }>;
}

export interface HanziItem {
  id: string;
  character: string;
  pinyin: string;
  meaning_vi: string;
  level: string;
  radicals_vi: string;
  structure_type_vi: string;
  stroke_count: number;
  stroke_order_steps_vi: string[];
  example_word: string;
  example_word_pinyin: string;
  example_word_vi: string;
}

export interface LearningSession {
  id: string;
  date_key: string;
  language: LanguageCode;
  skill: SkillKey | 'general';
  duration_minutes: number;
  note?: string;
  created_at: string;
}

export interface SpeakingSessionRecord {
  id: string;
  language: LanguageCode;
  mode: string;
  correction_mode: CorrectionMode;
  ai_method: 'external_chatgpt' | 'offline_practice' | 'backend_proxy';
  scenario_title: string;
  duration_minutes: number;
  turns_count: number;
  rating?: number;
  mistakes: Array<{ original: string; corrected: string; explanation_vi: string }>;
  new_vocabulary: string[];
  summary_vi?: string;
  created_at: string;
}

export interface WritingSubmission {
  id: string;
  language: LanguageCode;
  prompt_id: string;
  prompt_title: string;
  content: string;
  issues_count: number;
  feedback_summary: string;
  created_at: string;
}

export interface ErrorLogEntry {
  id: string;
  language: LanguageCode;
  skill: SkillKey;
  category: string;
  original_sentence: string;
  corrected_sentence: string;
  explanation_vi: string;
  occurrences: number;
  resolved: boolean;
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  next_review_at: string;
  created_at: string;
  updated_at: string;
}

export interface DailyTask {
  id: string;
  language: LanguageCode;
  skill: SkillKey;
  title: string;
  minutes: number;
  completed: boolean;
}

export interface DailyLearningPlan {
  date_key: string;
  tasks: DailyTask[];
  updated_at: string;
}

export interface VoiceSettings {
  expressive_mode: boolean;
  en_voice_name: string;
  zh_voice_name: string;
  default_rate: number;
  cloud_tts_enabled: boolean;
  cloud_tts_voice: string;
}

export interface AppSettings {
  id: 'singleton';
  daily_plan_config: {
    en_minutes: number;
    zh_minutes: number;
  };
  default_correction_mode: CorrectionMode;
  auto_timer_enabled: boolean;
  ai_proxy_enabled: boolean;
  ai_proxy_path: string;
  ai_proxy_daily_limit: number;
  ai_proxy_cost_ack: boolean;
  voice: VoiceSettings;
  team_code: string;
  auto_cloud_sync: boolean;
  updated_at: string;
}

export interface LanguageProgressSummary {
  language: LanguageCode;
  total_minutes: number;
  today_minutes: number;
  week_minutes: number;
  sessions_count: number;
  streak_days: number;
  days_over_20_min: number;
  days_over_10_min: number;
  vocab_learned: number;
  vocab_mastered: number;
  grammar_mastered: number;
  errors_open: number;
  errors_resolved: number;
  by_skill: Record<string, number>;
}
