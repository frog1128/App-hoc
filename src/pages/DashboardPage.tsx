import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Flame,
  Mic,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  AppSettings,
  DailyLearningPlan,
  ErrorLogEntry,
  GrammarLesson,
  LanguageCode,
  LanguageProgressSummary,
  LearningLevel,
  RouteId,
  UserAccount,
  VocabReview,
} from '../types';
import { isDue, toggleDailyTask } from '../lib/db';

interface DashboardPageProps {
  activeLanguage: LanguageCode;
  activeUser: UserAccount;
  settings: AppSettings;
  dailyPlan: DailyLearningPlan | null;
  progressEn: LanguageProgressSummary;
  progressZh: LanguageProgressSummary;
  levels: LearningLevel[];
  vocabTotal: number;
  reviews: VocabReview[];
  errors: ErrorLogEntry[];
  grammarLessons: GrammarLesson[];
  onNavigate: (route: RouteId) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function DashboardPage({
  activeLanguage,
  activeUser,
  settings,
  dailyPlan,
  progressEn,
  progressZh,
  levels,
  vocabTotal,
  reviews,
  errors,
  grammarLessons,
  onNavigate,
  onRefresh,
  onToast,
}: DashboardPageProps) {
  const isEn = activeLanguage === 'en';
  const targetMinutes =
    settings.daily_plan_config.en_minutes + settings.daily_plan_config.zh_minutes;
  const todayMinutes = progressEn.today_minutes + progressZh.today_minutes;
  const pct = Math.min(100, Math.round((todayMinutes / Math.max(1, targetMinutes)) * 100));

  const langReviews = reviews.filter((r) => r.language === activeLanguage);
  const dueCount = langReviews.filter((r) => r.status !== 'new' && isDue(r.next_review_at)).length;
  const totalLangVocab = vocabTotal;

  const langErrors = errors.filter((e) => e.language === activeLanguage && !e.resolved);
  const langLevel =
    levels.find((l) => l.language === activeLanguage && l.skill === 'speaking')?.level ??
    (isEn ? 'A1' : 'HSK1');
  const masteredGrammar = grammarLessons.filter(
    (g) => g.language === activeLanguage && g.status === 'mastered'
  ).length;
  const totalGrammar = grammarLessons.filter((g) => g.language === activeLanguage).length;
  const streak = Math.max(progressEn.streak_days, progressZh.streak_days);

  const tasks = dailyPlan?.tasks ?? [];
  const completedTasks = tasks.filter((t) => t.completed).length;

  const handleToggleTask = async (taskId: string) => {
    if (!dailyPlan) return;
    const completed = await toggleDailyTask(dailyPlan.date_key, taskId);
    await onRefresh();
    onToast(completed ? 'Đã hoàn thành nhiệm vụ & cộng phút học!' : 'Đã bỏ đánh dấu nhiệm vụ.');
  };

  return (
    <div className="page-stack">
      <div className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div>
            <h1 className="page-title">Xin chào, {activeUser.name}</h1>
            <p className="page-subtitle">
              Mục tiêu hôm nay: {settings.daily_plan_config.en_minutes}p Tiếng Anh +{' '}
              {settings.daily_plan_config.zh_minutes}p Tiếng Trung
            </p>
          </div>
          <div className="row-wrap">
            <span className={`badge ${isEn ? 'badge-en' : 'badge-zh'}`}>
              Đang học: {isEn ? 'Tiếng Anh' : 'Tiếng Trung'}
            </span>
            <span className="badge badge-warning">
              <Flame size={13} />
              Chuỗi {streak} ngày
            </span>
          </div>
        </div>

        <div className="stack-sm">
          <div className="row-between">
            <span style={{ fontSize: 13.5, fontWeight: 600 }}>
              Đã học: {todayMinutes} / {targetMinutes} phút
            </span>
            <span className="accent-text" style={{ fontSize: 14, fontWeight: 800 }}>
              {pct}%
            </span>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill ${activeLanguage}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="grid-3">
          <div className="stat-tile">
            <div className="stat-value accent-text">{langLevel}</div>
            <div className="stat-label">Trình độ {isEn ? 'Anh' : 'Trung'}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-value">
              {dueCount > 0 ? dueCount : totalLangVocab.toLocaleString('vi-VN')}
            </div>
            <div className="stat-label">
              {dueCount > 0
                ? `Từ ${isEn ? 'Anh' : 'Trung'} cần ôn (tổng ${totalLangVocab.toLocaleString('vi-VN')})`
                : `Tổng từ ${isEn ? 'Anh (A1–C2)' : 'Trung'} SRS`}
            </div>
          </div>
          <div className="stat-tile">
            <div className="stat-value">
              {masteredGrammar}/{totalGrammar}
            </div>
            <div className="stat-label">Ngữ pháp thành thạo</div>
          </div>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-accent btn-sm"
            onClick={() => onNavigate('speaking')}
          >
            <Mic size={15} />
            <span>Luyện Nói với AI Tutor</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('vocabulary')}
          >
            <BookOpen size={15} />
            <span>
              {dueCount > 0
                ? `Ôn ${dueCount} từ SRS`
                : `Học ${totalLangVocab.toLocaleString('vi-VN')} từ SRS`}
            </span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('team')}
          >
            <Users size={15} />
            <span>Team & Đồng bộ</span>
          </button>
        </div>
      </div>

      {langErrors.length > 0 && (
        <div className="card">
          <div className="row-between">
            <div className="row">
              <AlertTriangle size={18} color="var(--warning)" />
              <div>
                <div className="card-title">
                  {langErrors.length} điểm yếu {isEn ? 'Tiếng Anh' : 'Tiếng Trung'} cần sửa
                </div>
                <div className="card-meta">
                  Ví dụ gần nhất: “{langErrors[0].original_sentence}” → “
                  {langErrors[0].corrected_sentence}”
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={() => onNavigate('weakness')}
            >
              <span>Luyện ngay</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="card stack-md">
        <div className="row-between">
          <div>
            <h2 className="card-title">Kế hoạch học hôm nay</h2>
            <p className="card-meta">
              Hoàn thành {completedTasks}/{tasks.length} nhiệm vụ
            </p>
          </div>
          <span className="badge badge-neutral">
            <Sparkles size={12} /> Tự cộng phút khi tick
          </span>
        </div>

        <div className="stack-sm">
          {tasks.map((task) => (
            <button
              key={task.id}
              type="button"
              className="option-btn"
              onClick={() => handleToggleTask(task.id)}
              style={{
                background: task.completed ? 'var(--success-soft)' : 'var(--bg-surface)',
                borderColor: task.completed ? 'var(--success)' : 'var(--border-subtle)',
              }}
            >
              <div className="row" style={{ minWidth: 0 }}>
                {task.completed ? (
                  <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0 }} />
                ) : (
                  <Circle size={18} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                )}
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13.5,
                      fontWeight: 600,
                      textDecoration: task.completed ? 'line-through' : 'none',
                    }}
                  >
                    {task.title}
                  </div>
                  <div className="card-meta">
                    {task.language === 'en' ? 'Tiếng Anh' : 'Tiếng Trung'} • {task.minutes} phút
                  </div>
                </div>
              </div>
              <span className={`badge ${task.language === 'en' ? 'badge-en' : 'badge-zh'}`}>
                {task.language === 'en' ? 'Anh' : 'Trung'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
