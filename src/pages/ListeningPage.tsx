import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import curriculum from '../data/curriculum.json';
import type { LanguageCode, ListeningExercise, VoiceSettings } from '../types';
import { getActiveDB, logStudySession, logWeaknessError } from '../lib/db';
import { labelSubtype } from '../lib/labels';
import { AudioButton } from '../components/AudioButton';

interface ListeningPageProps {
  activeLanguage: LanguageCode;
  voiceSettings: VoiceSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function ListeningPage({
  activeLanguage,
  voiceSettings,
  onRefresh,
  onToast,
}: ListeningPageProps) {
  const isEn = activeLanguage === 'en';
  const list = (isEn ? curriculum.enListening : curriculum.zhListening) as ListeningExercise[];
  const [selectedId, setSelectedId] = useState(list[0]?.id ?? '');
  const [rate, setRate] = useState(0.95);
  const [showScript, setShowScript] = useState(false);
  const [textAnswer, setTextAnswer] = useState('');
  const [mcqAnswers, setMcqAnswers] = useState<Record<number, string>>({});
  const [checked, setChecked] = useState<boolean | null>(null);

  useEffect(() => {
    const next = (activeLanguage === 'en'
      ? curriculum.enListening
      : curriculum.zhListening) as ListeningExercise[];
    setSelectedId(next[0]?.id ?? '');
    setShowScript(false);
    setTextAnswer('');
    setMcqAnswers({});
    setChecked(null);
  }, [activeLanguage]);

  const current = list.find((x) => x.id === selectedId) ?? list[0];

  const handleCheck = async () => {
    if (!current) return;
    let isCorrect = false;
    let userRaw = '';
    let expected = '';

    if (current.questions && current.questions.length > 0) {
      let correctCount = 0;
      current.questions.forEach((q, idx) => {
        if (mcqAnswers[idx] === q.answer) correctCount += 1;
      });
      isCorrect = correctCount === current.questions.length;
      userRaw = Object.values(mcqAnswers).join(' / ') || '(chưa chọn)';
      expected = current.questions.map((q) => q.answer).join(' / ');
    } else if (current.summary_keywords && current.summary_keywords.length > 0) {
      if (!textAnswer.trim()) {
        onToast('Hãy nhập tóm tắt nội dung bạn nghe được.');
        return;
      }
      const lower = textAnswer.toLowerCase();
      const hit = current.summary_keywords.filter((k) => lower.includes(k.toLowerCase())).length;
      isCorrect = hit >= Math.max(1, Math.ceil(current.summary_keywords.length / 2));
      userRaw = textAnswer.trim();
      expected = current.summary_keywords.join(', ');
    } else {
      if (!textAnswer.trim()) {
        onToast('Hãy nhập nội dung bạn nghe được trước khi chấm điểm.');
        return;
      }
      const norm = (s: string) =>
        s
          .trim()
          .toLowerCase()
          .replace(/[.,?!。，？！’']/g, '')
          .replace(/\s+/g, ' ');
      expected = current.blank_answer || current.audio_script;
      userRaw = textAnswer.trim();
      isCorrect = norm(userRaw) === norm(expected);
    }

    setChecked(isCorrect);
    const db = getActiveDB();
    await logStudySession(
      {
        language: activeLanguage,
        skill: 'listening',
        duration_minutes: 3,
        note: `Luyện nghe: ${current.title}`,
      },
      db
    );

    if (!isCorrect) {
      await logWeaknessError(
        {
          language: activeLanguage,
          skill: 'listening',
          category: 'Pronunciation',
          original_sentence: userRaw,
          corrected_sentence: expected,
          explanation_vi: `Nghe nhầm trong bài "${current.title}".`,
        },
        db
      );
      onToast('Chưa chính xác — Đã tự động lưu vào Điểm yếu để ôn lại!');
    } else {
      onToast('Chính xác! Đã lưu tiến độ luyện nghe.');
    }
    await onRefresh();
  };

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">Luyện Nghe ({isEn ? 'Tiếng Anh' : 'Tiếng Trung'})</h1>
        <p className="page-subtitle">Nghe giọng biểu cảm theo tốc độ tùy chỉnh & tự động ghi nhận lỗi nghe nhầm</p>
      </div>

      <div className="chip-row">
        {list.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chip ${item.id === current?.id ? 'active' : ''}`}
            onClick={() => {
              setSelectedId(item.id);
              setShowScript(false);
              setTextAnswer('');
              setMcqAnswers({});
              setChecked(null);
            }}
          >
            {item.level} • {labelSubtype(item.subtype)}
          </button>
        ))}
      </div>

      {current && (
        <div className="card stack-md">
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <div>
              <h2 className="card-title">{current.title}</h2>
              <p className="card-meta">Chủ đề: {current.topic}</p>
            </div>
            <span className={`badge ${isEn ? 'badge-en' : 'badge-zh'}`}>
              {labelSubtype(current.subtype)}
            </span>
          </div>

          <div className="card-subtle row-between" style={{ flexWrap: 'wrap' }}>
            <AudioButton
              text={current.audio_script}
              language={activeLanguage}
              rate={rate}
              label="Nghe bài"
              voiceSettings={voiceSettings}
              onWarning={onToast}
            />
            <div className="row-wrap">
              {[0.75, 0.95, 1.15].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className={`chip ${rate === sp ? 'active' : ''}`}
                  style={{ minHeight: 32, padding: '2px 10px' }}
                  onClick={() => setRate(sp)}
                >
                  {sp}x
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setShowScript((s) => !s)}
              >
                {showScript ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{showScript ? 'Ẩn lời' : 'Xem lời'}</span>
              </button>
            </div>
          </div>

          {showScript && (
            <div className="card-subtle stack-sm">
              <div className={isEn ? '' : 'zh-text'} style={{ fontWeight: 600 }}>
                {current.audio_script}
              </div>
              {current.pinyin_script && <div className="card-meta">{current.pinyin_script}</div>}
              <div className="card-meta">{current.translation_vi}</div>
            </div>
          )}

          {current.blank_sentence && (
            <div className="card-subtle">
              <strong>Điền từ vào chỗ trống:</strong>{' '}
              <span className={isEn ? '' : 'zh-text'}>{current.blank_sentence}</span>
            </div>
          )}

          {current.questions && current.questions.length > 0 ? (
            <div className="stack-md">
              {current.questions.map((q, idx) => (
                <div key={idx} className="card-subtle stack-sm">
                  <div style={{ fontWeight: 700 }}>
                    Câu {idx + 1}: {q.question || q.prompt}
                  </div>
                  {q.options.map((opt, oi) => {
                    const picked = mcqAnswers[idx] === opt;
                    const cls =
                      checked === null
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
                        onClick={() => setMcqAnswers((prev) => ({ ...prev, [idx]: opt }))}
                      >
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                  {checked !== null && <div className="card-meta">{q.explanation_vi}</div>}
                </div>
              ))}
            </div>
          ) : (
            <textarea
              className="textarea"
              value={textAnswer}
              onChange={(e) => setTextAnswer(e.target.value)}
              placeholder={
                current.blank_sentence
                  ? 'Gõ từ còn thiếu bạn nghe được...'
                  : 'Gõ lại câu hoặc tóm tắt ý chính bạn vừa nghe được...'
              }
            />
          )}

          <button type="button" className="btn btn-accent btn-block" onClick={handleCheck}>
            <CheckCircle2 size={16} />
            <span>Chấm điểm & Lưu tiến độ</span>
          </button>

          {checked !== null && !current.questions && (
            <div className={`banner ${checked ? 'banner-success' : 'banner-warning'}`}>
              <div className="banner-body">
                <strong>{checked ? 'Chính xác!' : 'Đáp án chuẩn:'}</strong>{' '}
                {current.blank_answer ||
                  (current.summary_keywords ? current.summary_keywords.join(', ') : current.audio_script)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
