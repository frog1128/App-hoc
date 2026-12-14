import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import curriculum from '../data/curriculum.json';
import type {
  HanziItem,
  LanguageCode,
  VoiceSettings,
  WritingPrompt,
  WritingSubmission,
} from '../types';
import { checkTextOffline, type OfflineCheckResult } from '../lib/checker';
import { getActiveDB, logStudySession, logWeaknessError, nowIso } from '../lib/db';
import { labelErrorCategory, labelSubtype } from '../lib/labels';
import { AudioButton } from '../components/AudioButton';
import { HanziCanvas } from '../components/HanziCanvas';

interface WritingPageProps {
  activeLanguage: LanguageCode;
  history: WritingSubmission[];
  voiceSettings: VoiceSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function WritingPage({
  activeLanguage,
  history,
  voiceSettings,
  onRefresh,
  onToast,
}: WritingPageProps) {
  const isEn = activeLanguage === 'en';
  const prompts = (isEn ? curriculum.enWriting : curriculum.zhWriting) as WritingPrompt[];
  const hanziList = curriculum.hanziList as HanziItem[];

  const [tab, setTab] = useState<'prompts' | 'hanzi' | 'history'>('prompts');
  const [selectedPromptId, setSelectedPromptId] = useState(prompts[0]?.id ?? '');
  const [draft, setDraft] = useState('');
  const [feedback, setFeedback] = useState<OfflineCheckResult | null>(null);
  const [showSample, setShowSample] = useState(false);
  const [selectedHanziId, setSelectedHanziId] = useState(hanziList[0]?.id ?? '');

  // FIXED BUG: Reset draft, feedback, sample, and tab cleanly whenever Anh <-> Trung switches!
  useEffect(() => {
    const nextPrompts = (activeLanguage === 'en'
      ? curriculum.enWriting
      : curriculum.zhWriting) as WritingPrompt[];
    setSelectedPromptId(nextPrompts[0]?.id ?? '');
    setDraft('');
    setFeedback(null);
    setShowSample(false);
    if (activeLanguage === 'en' && tab === 'hanzi') {
      setTab('prompts');
    }
  }, [activeLanguage]);

  const currentPrompt = prompts.find((p) => p.id === selectedPromptId) ?? prompts[0];
  const currentHanzi = hanziList.find((h) => h.id === selectedHanziId) ?? hanziList[0];
  const langHistory = history
    .filter((h) => h.language === activeLanguage)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const handleCheckAndSave = async () => {
    if (!currentPrompt) return;
    if (!draft.trim()) {
      onToast('Hãy viết bài trả lời trước khi kiểm tra.');
      return;
    }
    const res = checkTextOffline(draft, activeLanguage, currentPrompt.key_phrases ?? []);
    setFeedback(res);

    const db = getActiveDB();
    for (const issue of res.issues) {
      if (issue.syncable) {
        await logWeaknessError(
          {
            language: activeLanguage,
            skill: 'writing',
            category: issue.category,
            original_sentence: issue.original,
            corrected_sentence: issue.corrected,
            explanation_vi: issue.explanation_vi,
          },
          db
        );
      }
    }

    await db.writing_history.put({
      id: `wrt-${Date.now()}`,
      language: activeLanguage,
      prompt_id: currentPrompt.id,
      prompt_title: currentPrompt.title,
      content: draft.trim(),
      issues_count: res.issues.length,
      feedback_summary:
        res.issues.length === 0
          ? 'Không phát hiện lỗi phổ biến.'
          : `Phát hiện ${res.issues.length} lỗi cần sửa.`,
      created_at: nowIso(),
    });
    await logStudySession(
      {
        language: activeLanguage,
        skill: 'writing',
        duration_minutes: 4,
        note: `Luyện viết: ${currentPrompt.title}`,
      },
      db
    );
    await onRefresh();
    onToast(
      res.issues.length > 0
        ? `Đã lưu bài viết & đồng bộ ${res.issues.length} lỗi sang Điểm yếu.`
        : 'Bài viết rất tốt! Đã lưu vào Lịch sử viết.'
    );
  };

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">Luyện Viết ({isEn ? 'Tiếng Anh' : 'Tiếng Trung'})</h1>
        <p className="page-subtitle">
          {isEn
            ? 'Sắp xếp câu, dịch Việt–Anh, viết email & tự động bắt lỗi ngữ pháp'
            : 'Dịch Việt–Trung, đặt câu & tập viết chữ Hán theo ô chữ Mễ'}
        </p>
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`chip ${tab === 'prompts' ? 'active' : ''}`}
          onClick={() => setTab('prompts')}
        >
          Bài tập viết ({prompts.length})
        </button>
        {!isEn && (
          <button
            type="button"
            className={`chip ${tab === 'hanzi' ? 'active' : ''}`}
            onClick={() => setTab('hanzi')}
          >
            Luyện chữ Hán & Thứ tự nét
          </button>
        )}
        <button
          type="button"
          className={`chip ${tab === 'history' ? 'active' : ''}`}
          onClick={() => setTab('history')}
        >
          Lịch sử viết ({langHistory.length})
        </button>
      </div>

      {tab === 'prompts' && currentPrompt && (
        <div className="stack-md">
          <div className="chip-row">
            {prompts.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip ${p.id === currentPrompt.id ? 'active' : ''}`}
                onClick={() => {
                  setSelectedPromptId(p.id);
                  setDraft('');
                  setFeedback(null);
                  setShowSample(false);
                }}
              >
                {p.level} • {labelSubtype(p.writing_type)}
              </button>
            ))}
          </div>

          <div className="card stack-md">
            <div>
              <h2 className="card-title">{currentPrompt.title}</h2>
              <p className="card-meta">{currentPrompt.instruction_vi}</p>
            </div>

            {currentPrompt.source_prompt && (
              <div className="card-subtle">
                <strong>Đề bài:</strong> {currentPrompt.source_prompt}
              </div>
            )}

            {currentPrompt.scrambled_words && currentPrompt.scrambled_words.length > 0 && (
              <div className="stack-sm">
                <span className="card-meta">Chạm từ để ghép nhanh vào bài:</span>
                <div className="row-wrap">
                  {currentPrompt.scrambled_words.map((word, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="chip"
                      onClick={() => setDraft((prev) => (prev ? `${prev} ${word}` : word))}
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <textarea
              className="textarea"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                isEn
                  ? 'Viết câu hoặc đoạn tiếng Anh của bạn tại đây...'
                  : 'Viết câu tiếng Trung (chữ Giản thể) tại đây...'
              }
            />

            <div className="row-wrap">
              <button type="button" className="btn btn-accent btn-sm" onClick={handleCheckAndSave}>
                <CheckCircle2 size={15} />
                <span>Kiểm tra lỗi & Lưu bài</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowSample((s) => !s)}
              >
                {showSample ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{showSample ? 'Ẩn bài mẫu' : 'Xem bài mẫu'}</span>
              </button>
            </div>

            {showSample && (
              <div className="card-subtle stack-sm">
                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <strong>Đáp án mẫu tham khảo:</strong>
                  <AudioButton
                    text={currentPrompt.sample_answer}
                    language={activeLanguage}
                    voiceSettings={voiceSettings}
                    onWarning={onToast}
                  />
                </div>
                <div className={isEn ? '' : 'zh-text'}>{currentPrompt.sample_answer}</div>
                {currentPrompt.sample_pinyin && (
                  <div className="card-meta">{currentPrompt.sample_pinyin}</div>
                )}
              </div>
            )}

            {feedback && (
              <div className="stack-sm">
                {feedback.issues.length === 0 ? (
                  <div className="banner banner-success">
                    <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                    <div className="banner-body">
                      Bài viết rõ ràng, không vi phạm các lỗi phổ biến!
                      {feedback.styleHints.length > 0 && (
                        <div style={{ marginTop: 4, fontSize: 12.5 }}>
                          Gợi ý: {feedback.styleHints.join(' ')}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  feedback.issues.map((iss, i) => (
                    <div key={i} className="banner banner-warning">
                      <AlertCircle size={18} style={{ flexShrink: 0 }} />
                      <div className="banner-body">
                        <span className="badge badge-warning" style={{ marginBottom: 4 }}>
                          {labelErrorCategory(iss.category)}
                        </span>
                        <div>
                          <strong>Câu gốc:</strong> {iss.original}
                        </div>
                        <div>
                          <strong>Câu sửa chuẩn:</strong>{' '}
                          <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                            {iss.corrected}
                          </span>
                        </div>
                        <div>{iss.explanation_vi}</div>
                      </div>
                    </div>
                  ))
                )}

                {feedback.missingKeyPhrases.length > 0 && (
                  <div className="card-subtle card-meta">
                    Cụm từ gợi ý nên bổ sung: {feedback.missingKeyPhrases.join(', ')}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'hanzi' && !isEn && currentHanzi && (
        <div className="card stack-md">
          <div className="chip-row">
            {hanziList.map((h) => (
              <button
                key={h.id}
                type="button"
                className={`chip ${h.id === currentHanzi.id ? 'active' : ''}`}
                onClick={() => setSelectedHanziId(h.id)}
              >
                <span className="zh-text">{h.character}</span> ({h.pinyin})
              </button>
            ))}
          </div>

          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <div>
              <h2 className="card-title">
                <span className="zh-text" style={{ fontSize: 22 }}>
                  {currentHanzi.character}
                </span>{' '}
                — {currentHanzi.pinyin} ({currentHanzi.meaning_vi})
              </h2>
              <p className="card-meta">
                {currentHanzi.radicals_vi} • {currentHanzi.stroke_count} nét •{' '}
                {currentHanzi.level}
              </p>
            </div>
            <AudioButton
              text={currentHanzi.character}
              language="zh"
              voiceSettings={voiceSettings}
              onWarning={onToast}
            />
          </div>

          <HanziCanvas character={currentHanzi.character} />

          <div className="card-subtle stack-sm">
            <div>
              <strong>Thứ tự nét ({currentHanzi.structure_type_vi}):</strong>
              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                {currentHanzi.stroke_order_steps_vi.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ul>
            </div>
            <div>
              <strong>Từ ghép mẫu:</strong>{' '}
              <span className="zh-text">{currentHanzi.example_word}</span> (
              {currentHanzi.example_word_pinyin}) — {currentHanzi.example_word_vi}
            </div>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="stack-sm">
          {langHistory.length === 0 ? (
            <div className="card empty-state">Chưa có bài viết nào được lưu.</div>
          ) : (
            langHistory.map((h) => (
              <div key={h.id} className="card stack-sm">
                <div className="row-between">
                  <strong>{h.prompt_title}</strong>
                  <span className="card-meta">
                    {new Date(h.created_at).toLocaleString('vi-VN')}
                  </span>
                </div>
                <p className={isEn ? '' : 'zh-text'}>{h.content}</p>
                <div className="card-meta">{h.feedback_summary}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
