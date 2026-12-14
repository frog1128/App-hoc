import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import curriculum from '../data/curriculum.json';
import type { LanguageCode, ReadingPassage, VoiceSettings } from '../types';
import { getActiveDB, logStudySession } from '../lib/db';
import { AudioButton } from '../components/AudioButton';

interface ReadingPageProps {
  activeLanguage: LanguageCode;
  voiceSettings: VoiceSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function ReadingPage({
  activeLanguage,
  voiceSettings,
  onRefresh,
  onToast,
}: ReadingPageProps) {
  const isEn = activeLanguage === 'en';
  const passages = (isEn ? curriculum.enReading : curriculum.zhReading) as ReadingPassage[];
  const [selectedId, setSelectedId] = useState(passages[0]?.id ?? '');
  const [showTranslation, setShowTranslation] = useState(false);
  const [showPinyin, setShowPinyin] = useState(true);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const next = (activeLanguage === 'en'
      ? curriculum.enReading
      : curriculum.zhReading) as ReadingPassage[];
    setSelectedId(next[0]?.id ?? '');
    setShowTranslation(false);
    setAnswers({});
    setSubmitted(false);
  }, [activeLanguage]);

  const current = passages.find((p) => p.id === selectedId) ?? passages[0];
  const fullAudioText = current ? current.paragraphs.map((p) => p.text).join(' ') : '';

  const handleSubmit = async () => {
    if (!current) return;
    let correct = 0;
    current.questions.forEach((q, idx) => {
      if (answers[idx] === q.answer) correct += 1;
    });
    const pct = Math.round((correct / Math.max(1, current.questions.length)) * 100);
    setSubmitted(true);
    const db = getActiveDB();
    await logStudySession(
      {
        language: activeLanguage,
        skill: 'reading',
        duration_minutes: 4,
        note: `Đọc hiểu: ${current.title} (${pct}%)`,
      },
      db
    );
    await onRefresh();
    onToast(`Hoàn thành bài đọc hiểu: ${correct}/${current.questions.length} (${pct}%)!`);
  };

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">Đọc hiểu ({isEn ? 'Tiếng Anh' : 'Tiếng Trung'})</h1>
        <p className="page-subtitle">Bài đọc công sở, từ vựng trọng tâm và câu hỏi kiểm tra hiểu bài</p>
      </div>

      <div className="chip-row">
        {passages.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`chip ${p.id === current?.id ? 'active' : ''}`}
            onClick={() => {
              setSelectedId(p.id);
              setAnswers({});
              setSubmitted(false);
            }}
          >
            {p.level} • {p.topic}
          </button>
        ))}
      </div>

      {current && (
        <div className="stack-md">
          <div className="card stack-md">
            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <h2 className="card-title">{current.title}</h2>
              <AudioButton
                text={fullAudioText}
                language={activeLanguage}
                slowOption
                label="Đọc toàn bài"
                voiceSettings={voiceSettings}
                onWarning={onToast}
              />
            </div>

            <div className="stack-md">
              {current.paragraphs.map((para, idx) => (
                <div key={idx} className="stack-sm">
                  <p className={isEn ? '' : 'zh-text'} style={{ fontSize: 16, lineHeight: 1.75 }}>
                    {para.text}
                  </p>
                  {!isEn && showPinyin && para.pinyin && (
                    <div className="card-subtle card-meta" style={{ lineHeight: 1.65 }}>
                      {para.pinyin}
                    </div>
                  )}
                  {showTranslation && (
                    <div className="card-subtle" style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      {para.translation_vi}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="row-wrap">
              {!isEn && (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => setShowPinyin((s) => !s)}
                >
                  {showPinyin ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{showPinyin ? 'Ẩn Pinyin' : 'Hiện Pinyin'}</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setShowTranslation((s) => !s)}
              >
                {showTranslation ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{showTranslation ? 'Ẩn bản dịch' : 'Xem bản dịch tiếng Việt'}</span>
              </button>
            </div>

            <div className="stack-sm">
              <strong>Từ vựng quan trọng trong bài:</strong>
              <div className="row-wrap">
                {current.key_vocab.map((kv, i) => (
                  <span key={i} className="badge badge-neutral">
                    <strong className={isEn ? '' : 'zh-text'}>{kv.term}</strong>
                    {kv.pronunciation ? ` (${kv.pronunciation})` : ''}: {kv.meaning_vi}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="card stack-md">
            <h3 className="card-title">Câu hỏi đọc hiểu</h3>
            {current.questions.map((q, idx) => (
              <div key={idx} className="card-subtle stack-sm">
                <div style={{ fontWeight: 700 }}>
                  Câu {idx + 1}: {q.question || q.prompt}
                </div>
                {q.options.map((opt, oi) => {
                  const picked = answers[idx] === opt;
                  const cls = !submitted
                    ? picked
                      ? 'selected'
                      : ''
                    : opt === q.answer
                    ? 'correct'
                    : picked
                    ? 'wrong'
                    : '';
                  return (
                    <button
                      key={oi}
                      type="button"
                      className={`option-btn ${cls}`}
                      disabled={submitted}
                      onClick={() => setAnswers((prev) => ({ ...prev, [idx]: opt }))}
                    >
                      <span>{opt}</span>
                    </button>
                  );
                })}
                {submitted && <div className="card-meta">{q.explanation_vi}</div>}
              </div>
            ))}
            <button type="button" className="btn btn-accent btn-block" onClick={handleSubmit}>
              <CheckCircle2 size={16} />
              <span>Chấm điểm bài đọc</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
