import { CheckCircle2, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ErrorLogEntry, LanguageCode, VoiceSettings } from '../types';
import { computeSm2, getActiveDB, nowIso } from '../lib/db';
import { labelErrorCategory, labelSkill } from '../lib/labels';
import { AudioButton } from '../components/AudioButton';

interface WeaknessPageProps {
  activeLanguage: LanguageCode;
  errors: ErrorLogEntry[];
  voiceSettings: VoiceSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function WeaknessPage({
  activeLanguage,
  errors,
  voiceSettings,
  onRefresh,
  onToast,
}: WeaknessPageProps) {
  const [langFilter, setLangFilter] = useState<'all' | LanguageCode>(activeLanguage);
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [drillMode, setDrillMode] = useState(false);
  const [drillIdx, setDrillIdx] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  const filtered = useMemo(() => {
    return errors
      .filter((e) => {
        if (langFilter !== 'all' && e.language !== langFilter) return false;
        if (statusFilter === 'open' && e.resolved) return false;
        if (statusFilter === 'resolved' && !e.resolved) return false;
        return true;
      })
      .sort((a, b) => b.occurrences - a.occurrences);
  }, [errors, langFilter, statusFilter]);

  const openList = filtered.filter((e) => !e.resolved);
  const currentDrill = openList[drillIdx % Math.max(1, openList.length)];

  const handleToggleResolved = async (e: ErrorLogEntry) => {
    const db = getActiveDB();
    await db.error_log.put({ ...e, resolved: !e.resolved, updated_at: nowIso() });
    await onRefresh();
    onToast(e.resolved ? 'Đã mở lại lỗi để ôn tiếp.' : 'Đã đánh dấu khắc phục thành công!');
  };

  const handleDelete = async (id: string) => {
    const db = getActiveDB();
    await db.error_log.delete(id);
    await onRefresh();
    onToast('Đã xóa bản ghi lỗi.');
  };

  const handleDrillRate = async (quality: number) => {
    if (!currentDrill) return;
    const db = getActiveDB();
    const next = computeSm2(currentDrill, quality);
    await db.error_log.put({
      ...currentDrill,
      repetitions: next.repetitions,
      interval_days: next.interval_days,
      ease_factor: next.ease_factor,
      next_review_at: next.next_review_at,
      resolved: quality >= 5 && next.repetitions >= 2 ? true : currentDrill.resolved,
      updated_at: nowIso(),
    });
    setShowAnswer(false);
    setDrillIdx((i) => i + 1);
    await onRefresh();
    onToast(quality >= 4 ? `Tốt lắm! Hẹn ôn lại sau ${next.interval_days} ngày.` : 'Sẽ nhắc lại sớm!');
  };

  return (
    <div className="page-stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Điểm yếu của tôi (My Weakness)</h1>
          <p className="page-subtitle">
            Tự động tổng hợp lỗi từ Nghe, Nói, Viết và ưu tiên đưa vào Prompt AI Tutor
          </p>
        </div>
        {openList.length > 0 && (
          <button
            type="button"
            className="btn btn-sm btn-accent"
            onClick={() => {
              setDrillMode((d) => !d);
              setShowAnswer(false);
            }}
          >
            {drillMode ? 'Về danh sách' : `Luyện ngay (${openList.length})`}
          </button>
        )}
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`chip ${langFilter === 'all' ? 'active' : ''}`}
          onClick={() => setLangFilter('all')}
        >
          Cả 2 ngôn ngữ
        </button>
        <button
          type="button"
          className={`chip ${langFilter === 'en' ? 'active' : ''}`}
          onClick={() => setLangFilter('en')}
        >
          Tiếng Anh
        </button>
        <button
          type="button"
          className={`chip ${langFilter === 'zh' ? 'active' : ''}`}
          onClick={() => setLangFilter('zh')}
        >
          Tiếng Trung
        </button>
        <button
          type="button"
          className={`chip ${statusFilter === 'open' ? 'active' : ''}`}
          onClick={() => setStatusFilter('open')}
        >
          Cần sửa
        </button>
        <button
          type="button"
          className={`chip ${statusFilter === 'resolved' ? 'active' : ''}`}
          onClick={() => setStatusFilter('resolved')}
        >
          Đã khắc phục
        </button>
      </div>

      {drillMode && currentDrill ? (
        <div className="card stack-md">
          <div className="row-between">
            <span className={`badge ${currentDrill.language === 'en' ? 'badge-en' : 'badge-zh'}`}>
              {labelSkill(currentDrill.skill, currentDrill.language)} • Mắc {currentDrill.occurrences} lần
            </span>
            <span className="badge badge-warning">
              {labelErrorCategory(currentDrill.category)}
            </span>
          </div>

          <div className="card-subtle">
            <div className="card-meta">Hãy tự sửa câu sau cho chuẩn:</div>
            <div
              className={currentDrill.language === 'zh' ? 'zh-text' : ''}
              style={{ fontSize: 18, fontWeight: 700, color: 'var(--danger)', marginTop: 6 }}
            >
              “{currentDrill.original_sentence}”
            </div>
          </div>

          {!showAnswer ? (
            <button
              type="button"
              className="btn btn-accent btn-block"
              onClick={() => setShowAnswer(true)}
            >
              Xem câu sửa chuẩn
            </button>
          ) : (
            <div className="stack-md">
              <div className="banner banner-success">
                <div className="banner-body">
                  <div style={{ fontWeight: 800, fontSize: 16 }}>
                    ✓ {currentDrill.corrected_sentence}
                  </div>
                  <div style={{ marginTop: 4 }}>{currentDrill.explanation_vi}</div>
                </div>
              </div>
              <AudioButton
                text={currentDrill.corrected_sentence}
                language={currentDrill.language}
                slowOption
                voiceSettings={voiceSettings}
                onWarning={onToast}
              />
              <div className="grid-2">
                <button
                  type="button"
                  className="btn btn-danger-soft"
                  onClick={() => handleDrillRate(1)}
                >
                  Vẫn hay nhầm
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleDrillRate(4)}
                >
                  Đã nhớ cách sửa
                </button>
              </div>
            </div>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card empty-state">
          <CheckCircle2 size={30} color="var(--success)" />
          <p>Không có điểm yếu nào trong bộ lọc này!</p>
        </div>
      ) : (
        <div className="stack-sm">
          {filtered.map((err) => (
            <div key={err.id} className="card stack-sm">
              <div className="row-between" style={{ flexWrap: 'wrap' }}>
                <div className="row-wrap">
                  <span className={`badge ${err.language === 'en' ? 'badge-en' : 'badge-zh'}`}>
                    {err.language === 'en' ? 'Anh' : 'Trung'} •{' '}
                    {labelSkill(err.skill, err.language)}
                  </span>
                  <span className="badge badge-warning">{labelErrorCategory(err.category)}</span>
                  <span className="badge badge-neutral">Mắc {err.occurrences} lần</span>
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => handleToggleResolved(err)}
                  >
                    {err.resolved ? <RotateCcw size={13} /> : <CheckCircle2 size={13} />}
                    <span>{err.resolved ? 'Mở lại' : 'Đã sửa'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-soft"
                    aria-label="Xóa lỗi"
                    onClick={() => handleDelete(err.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <div style={{ fontSize: 14.5 }}>
                <span style={{ color: 'var(--danger)' }}>✗ {err.original_sentence}</span>
                <br />
                <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                  ✓ {err.corrected_sentence}
                </span>
              </div>
              <div className="card-meta">{err.explanation_vi}</div>
              <div>
                <AudioButton
                  text={err.corrected_sentence}
                  language={err.language}
                  voiceSettings={voiceSettings}
                  onWarning={onToast}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
