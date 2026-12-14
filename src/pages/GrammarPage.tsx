import { CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GrammarLesson, LanguageCode, VoiceSettings } from '../types';
import { getActiveDB, logStudySession } from '../lib/db';
import { AudioButton } from '../components/AudioButton';

interface GrammarPageProps {
  activeLanguage: LanguageCode;
  lessons: GrammarLesson[];
  voiceSettings: VoiceSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function GrammarPage({
  activeLanguage,
  lessons,
  voiceSettings,
  onRefresh,
  onToast,
}: GrammarPageProps) {
  const isEn = activeLanguage === 'en';
  const langLessons = lessons
    .filter((l) => l.language === activeLanguage)
    .sort((a, b) => a.order_index - b.order_index);

  const [selectedId, setSelectedId] = useState(langLessons[0]?.id ?? '');
  const [subTab, setSubTab] = useState<'theory' | 'practice' | 'mastery'>('theory');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setSelectedId(langLessons[0]?.id ?? '');
    setSubTab('theory');
    setAnswers({});
    setSubmitted(false);
  }, [activeLanguage]);

  const current = langLessons.find((l) => l.id === selectedId) ?? langLessons[0];
  const questions =
    subTab === 'mastery' ? current?.test_questions ?? [] : current?.exercises ?? [];

  const handleSubmit = async () => {
    if (!current || questions.length === 0) return;
    let correct = 0;
    questions.forEach((q, i) => {
      if (answers[i] === q.answer) correct += 1;
    });
    const pct = Math.round((correct / questions.length) * 100);
    setSubmitted(true);

    const db = getActiveDB();
    const isMastered = subTab === 'mastery' && pct >= 80;
    await db.grammar_lessons.put({
      ...current,
      status: isMastered ? 'mastered' : current.status === 'mastered' ? 'mastered' : 'in_progress',
      best_score: Math.max(current.best_score ?? 0, pct),
    });
    await logStudySession(
      {
        language: activeLanguage,
        skill: 'grammar',
        duration_minutes: 3,
        note: `Ngữ pháp: ${current.title} (${pct}%)`,
      },
      db
    );
    await onRefresh();
    onToast(
      isMastered
        ? `Xuất sắc (${pct}%)! Đã đạt thành thạo bài ngữ pháp này.`
        : `Kết quả: ${correct}/${questions.length} (${pct}%).`
    );
  };

  return (
    <div className="page-stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Ngữ pháp ({isEn ? 'Tiếng Anh' : 'Tiếng Trung'})</h1>
          <p className="page-subtitle">Lý thuyết ngắn gọn, so sánh với tiếng Việt & bài kiểm tra thành thạo</p>
        </div>
      </div>

      <div className="chip-row">
        {langLessons.map((l) => (
          <button
            key={l.id}
            type="button"
            className={`chip ${l.id === current?.id ? 'active' : ''}`}
            onClick={() => {
              setSelectedId(l.id);
              setSubTab('theory');
              setAnswers({});
              setSubmitted(false);
            }}
          >
            <span>
              {l.level} • {l.title.split(':')[0]}
            </span>
            {l.status === 'mastered' && <CheckCircle2 size={14} />}
          </button>
        ))}
      </div>

      {current && (
        <div className="card stack-md">
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <div>
              <h2 className="card-title">{current.title}</h2>
              <p className="card-meta">{current.summary_vi}</p>
            </div>
            <span
              className={`badge ${
                current.status === 'mastered' ? 'badge-success' : 'badge-neutral'
              }`}
            >
              {current.status === 'mastered'
                ? `Thành thạo (${current.best_score ?? 100}%)`
                : 'Đang học'}
            </span>
          </div>

          <div className="chip-row">
            <button
              type="button"
              className={`chip ${subTab === 'theory' ? 'active' : ''}`}
              onClick={() => {
                setSubTab('theory');
                setSubmitted(false);
              }}
            >
              Lý thuyết & Ví dụ
            </button>
            <button
              type="button"
              className={`chip ${subTab === 'practice' ? 'active' : ''}`}
              onClick={() => {
                setSubTab('practice');
                setAnswers({});
                setSubmitted(false);
              }}
            >
              Luyện tập ({current.exercises?.length ?? 0})
            </button>
            <button
              type="button"
              className={`chip ${subTab === 'mastery' ? 'active' : ''}`}
              onClick={() => {
                setSubTab('mastery');
                setAnswers({});
                setSubmitted(false);
              }}
            >
              Kiểm tra thành thạo (≥80%)
            </button>
          </div>

          {subTab === 'theory' ? (
            <div className="stack-md">
              {current.structure && (
                <div className="banner banner-info">
                  <div className="banner-body" style={{ whiteSpace: 'pre-line' }}>
                    <strong>Công thức:</strong>
                    <br />
                    <code>{current.structure}</code>
                  </div>
                </div>
              )}
              <p style={{ whiteSpace: 'pre-line' }}>{current.theory_vi}</p>
              {current.comparisons && current.comparisons.length > 0 && (
                <div className="stack-sm">
                  <strong>Lỗi thường gặp & Cách sửa đúng:</strong>
                  {current.comparisons.map((c, idx) => (
                    <div key={idx} className="card-subtle" style={{ fontSize: 13.5 }}>
                      <div style={{ fontWeight: 700, marginBottom: 2 }}>{c.confused_with}</div>
                      <div>
                        <span style={{ color: 'var(--danger)' }}>✗ {c.wrong_example}</span> →{' '}
                        <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                          ✓ {c.right_example}
                        </span>
                      </div>
                      <div className="card-meta" style={{ marginTop: 2 }}>
                        {c.difference_vi}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="stack-sm">
                <strong>Ví dụ thực tế:</strong>
                {(current.examples ?? []).map((ex, i) => (
                  <div key={i} className="card-subtle row-between" style={{ flexWrap: 'wrap' }}>
                    <div>
                      <div className={isEn ? '' : 'zh-text'} style={{ fontWeight: 600 }}>
                        {ex.target}
                      </div>
                      {ex.pinyin && <div className="card-meta">{ex.pinyin}</div>}
                      <div className="card-meta">{ex.translation_vi}</div>
                    </div>
                    <AudioButton
                      text={ex.target}
                      language={activeLanguage}
                      voiceSettings={voiceSettings}
                      onWarning={onToast}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="stack-md">
              {questions.map((q, idx) => (
                <div key={q.id || idx} className="card-subtle stack-sm">
                  <div style={{ fontWeight: 700 }}>
                    Câu {idx + 1}: {q.prompt || q.question}
                  </div>
                  <div className="stack-sm">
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
                  </div>
                  {submitted && <div className="card-meta">{q.explanation_vi}</div>}
                </div>
              ))}
              {!submitted ? (
                <button type="button" className="btn btn-accent btn-block" onClick={handleSubmit}>
                  Chấm điểm & Lưu tiến độ
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-block"
                  onClick={() => {
                    setAnswers({});
                    setSubmitted(false);
                  }}
                >
                  Làm lại bài này
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
