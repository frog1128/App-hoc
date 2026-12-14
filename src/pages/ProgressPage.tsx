import { Flame, Trophy } from 'lucide-react';
import { useState } from 'react';
import type {
  LanguageCode,
  LanguageProgressSummary,
  LearningLevel,
  LearningSession,
} from '../types';
import { labelSkill } from '../lib/labels';

interface ProgressPageProps {
  activeLanguage: LanguageCode;
  progressEn: LanguageProgressSummary;
  progressZh: LanguageProgressSummary;
  levels: LearningLevel[];
  sessions: LearningSession[];
}

export function ProgressPage({
  activeLanguage,
  progressEn,
  progressZh,
  levels,
  sessions,
}: ProgressPageProps) {
  const [tab, setTab] = useState<LanguageCode>(activeLanguage);
  const prog = tab === 'en' ? progressEn : progressZh;
  const langSessions = sessions
    .filter((s) => s.language === tab)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 20);
  const langLevels = levels.filter((l) => l.language === tab);

  const milestoneDays = tab === 'en' ? prog.days_over_20_min : prog.days_over_10_min;
  const milestoneLabel =
    tab === 'en' ? 'Buổi học ≥ 20 phút Tiếng Anh (mục tiêu 90 ngày)' : 'Buổi học ≥ 10 phút Tiếng Trung (mục tiêu 90 ngày)';
  const milestonePct = Math.min(100, Math.round((milestoneDays / 90) * 100));

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">Tiến độ học tập</h1>
        <p className="page-subtitle">Theo dõi tách biệt Tiếng Anh và Tiếng Trung theo ngày, kỹ năng và mốc 90 ngày</p>
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`chip ${tab === 'en' ? 'active' : ''}`}
          onClick={() => setTab('en')}
        >
          Tiếng Anh ({progressEn.total_minutes} phút)
        </button>
        <button
          type="button"
          className={`chip ${tab === 'zh' ? 'active' : ''}`}
          onClick={() => setTab('zh')}
        >
          Tiếng Trung ({progressZh.total_minutes} phút)
        </button>
      </div>

      <div className="grid-3">
        <div className="stat-tile">
          <div className="stat-value">{prog.total_minutes}p</div>
          <div className="stat-label">Tổng thời gian</div>
        </div>
        <div className="stat-tile">
          <div className="stat-value">
            <Flame size={18} style={{ display: 'inline', verticalAlign: 'middle', color: 'var(--warning)' }} />{' '}
            {prog.streak_days} ngày
          </div>
          <div className="stat-label">Chuỗi học liên tiếp</div>
        </div>
        <div className="stat-tile">
          <div className="stat-value">{prog.sessions_count}</div>
          <div className="stat-label">Phiên đã hoàn thành</div>
        </div>
      </div>

      <div className="card stack-sm">
        <div className="row-between">
          <div className="row">
            <Trophy size={17} color="var(--warning)" />
            <strong>{milestoneLabel}</strong>
          </div>
          <span className="badge badge-success">
            {milestoneDays} / 90 ngày
          </span>
        </div>
        <div className="progress-track">
          <div className={`progress-fill ${tab}`} style={{ width: `${milestonePct}%` }} />
        </div>
        <div className="grid-3" style={{ marginTop: 6 }}>
          <div className="card-subtle">
            <div style={{ fontWeight: 800 }}>{prog.vocab_mastered}</div>
            <div className="card-meta">Từ đã thuộc</div>
          </div>
          <div className="card-subtle">
            <div style={{ fontWeight: 800 }}>{prog.grammar_mastered}</div>
            <div className="card-meta">Ngữ pháp đạt</div>
          </div>
          <div className="card-subtle">
            <div style={{ fontWeight: 800 }}>{prog.errors_resolved}</div>
            <div className="card-meta">Lỗi đã sửa</div>
          </div>
        </div>
      </div>

      <div className="card stack-sm">
        <h2 className="card-title">Phân bổ thời gian theo kỹ năng</h2>
        {Object.keys(prog.by_skill).length === 0 ? (
          <p className="card-meta">Chưa có dữ liệu phiên học cho ngôn ngữ này.</p>
        ) : (
          <div className="stack-sm">
            {Object.entries(prog.by_skill).map(([skill, mins]) => {
              const p = Math.min(100, Math.round((mins / Math.max(1, prog.total_minutes)) * 100));
              return (
                <div key={skill} className="stack-sm" style={{ gap: 4 }}>
                  <div className="row-between" style={{ fontSize: 13 }}>
                    <span>{labelSkill(skill, tab)}</span>
                    <strong>{mins} phút</strong>
                  </div>
                  <div className="progress-track" style={{ height: 7 }}>
                    <div className={`progress-fill ${tab}`} style={{ width: `${p}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card stack-sm">
        <h2 className="card-title">Trình độ kỹ năng hiện tại</h2>
        <div className="row-wrap">
          {langLevels.map((l) => (
            <span key={l.id} className={`badge ${tab === 'en' ? 'badge-en' : 'badge-zh'}`}>
              {labelSkill(l.skill, tab)}: {l.level}
            </span>
          ))}
        </div>
      </div>

      <div className="card stack-sm">
        <h2 className="card-title">Lịch sử phiên học gần đây</h2>
        {langSessions.length === 0 ? (
          <p className="card-meta">Chưa có phiên học nào được ghi nhận.</p>
        ) : (
          <div className="stack-sm">
            {langSessions.map((s) => (
              <div key={s.id} className="row-between card-subtle">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{s.note || 'Phiên học'}</div>
                  <div className="card-meta">
                    {s.date_key} • {labelSkill(s.skill, tab)}
                  </div>
                </div>
                <span className={`badge ${tab === 'en' ? 'badge-en' : 'badge-zh'}`}>
                  +{s.duration_minutes}p
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
