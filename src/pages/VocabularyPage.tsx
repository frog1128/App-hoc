import { Bookmark, CheckCircle2, Plus, RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import curriculum from '../data/curriculum.json';
import type { LanguageCode, VocabItem, VocabReview, VoiceSettings } from '../types';
import { computeSm2, getActiveDB, isDue, logStudySession, makeDedupeKey, nowIso } from '../lib/db';
import { AudioButton } from '../components/AudioButton';
import { Modal } from '../components/Modal';

interface VocabularyPageProps {
  activeLanguage: LanguageCode;
  vocabList: VocabItem[];
  reviews: VocabReview[];
  voiceSettings: VoiceSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function VocabularyPage({
  activeLanguage,
  vocabList,
  reviews,
  voiceSettings,
  onRefresh,
  onToast,
}: VocabularyPageProps) {
  const isEn = activeLanguage === 'en';
  const [tab, setTab] = useState<'browse' | 'flashcard' | 'quiz'>('browse');
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState('all');
  const [onlyHard, setOnlyHard] = useState(false);

  // Flashcard state
  const [flipped, setFlipped] = useState(false);

  // Quiz state
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizSelected, setQuizSelected] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);

  // Add custom word modal
  const [addOpen, setAddOpen] = useState(false);
  const [newTerm, setNewTerm] = useState('');
  const [newPron, setNewPron] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newExampleVi, setNewExampleVi] = useState('');
  const [newTopic, setNewTopic] = useState('Office');

  const langVocab = useMemo(
    () => vocabList.filter((v) => v.language === activeLanguage),
    [vocabList, activeLanguage]
  );

  const reviewMap = useMemo(() => {
    const m = new Map<string, VocabReview>();
    for (const r of reviews) m.set(r.vocabulary_id, r);
    return m;
  }, [reviews]);

  const dueQueue = useMemo(() => {
    return langVocab.filter((v) => {
      const r = reviewMap.get(v.id);
      return !r || isDue(r.next_review_at);
    });
  }, [langVocab, reviewMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return langVocab.filter((v) => {
      if (topic !== 'all' && v.topic !== topic) return false;
      if (onlyHard && !v.is_hard) return false;
      if (!q) return true;
      return (
        v.term.toLowerCase().includes(q) ||
        v.meaning_vi.toLowerCase().includes(q) ||
        (v.pronunciation ?? '').toLowerCase().includes(q)
      );
    });
  }, [langVocab, search, topic, onlyHard]);

  const currentCard = dueQueue[0];

  const handleRateCard = async (quality: number) => {
    if (!currentCard) return;
    const db = getActiveDB();
    const prev = reviewMap.get(currentCard.id) ?? {
      id: `rev-${currentCard.id}`,
      vocabulary_id: currentCard.id,
      language: activeLanguage,
      status: 'new' as const,
      repetitions: 0,
      interval_days: 0,
      ease_factor: 2.5,
      next_review_at: nowIso(),
    };
    const next = computeSm2(prev, quality);
    await db.vocabulary_review.put({ ...prev, ...next });
    await logStudySession(
      {
        language: activeLanguage,
        skill: 'vocabulary',
        duration_minutes: 1,
        note: `Ôn SRS từ: ${currentCard.term}`,
      },
      db
    );
    setFlipped(false);
    await onRefresh();
    onToast(
      quality >= 4
        ? `Nhớ tốt! Lịch ôn lại sau ${next.interval_days} ngày.`
        : quality === 3
        ? `Đã lưu. Ôn lại sau ${next.interval_days} ngày.`
        : 'Đã đưa lại vào danh sách ôn sớm.'
    );
  };

  const handleToggleHard = async (v: VocabItem) => {
    const db = getActiveDB();
    await db.vocabulary.put({ ...v, is_hard: !v.is_hard });
    await onRefresh();
  };

  const handleAddWord = async () => {
    if (!newTerm.trim() || !newMeaning.trim()) {
      onToast('Vui lòng nhập Từ vựng và Nghĩa tiếng Việt.');
      return;
    }
    const db = getActiveDB();
    const id = `custom-${Date.now()}`;
    const ts = nowIso();
    const item: VocabItem = {
      id,
      dedupe_key: makeDedupeKey(activeLanguage, newTerm),
      language: activeLanguage,
      term: newTerm.trim(),
      pronunciation: newPron.trim(),
      meaning_vi: newMeaning.trim(),
      example_sentence: newExample.trim() || newTerm.trim(),
      example_translation_vi: newExampleVi.trim() || newMeaning.trim(),
      level: isEn ? 'A2' : 'HSK2',
      topic: newTopic,
      is_hard: false,
      is_custom: true,
      created_at: ts,
    };
    await db.vocabulary.put(item);
    await db.vocabulary_review.put({
      id: `rev-${id}`,
      vocabulary_id: id,
      language: activeLanguage,
      status: 'new',
      repetitions: 0,
      interval_days: 0,
      ease_factor: 2.5,
      next_review_at: ts,
    });
    setNewTerm('');
    setNewPron('');
    setNewMeaning('');
    setNewExample('');
    setNewExampleVi('');
    setAddOpen(false);
    await onRefresh();
    onToast(`Đã thêm từ “${item.term}” vào kho SRS!`);
  };

  const quizWord = langVocab[quizIdx % Math.max(1, langVocab.length)];
  const quizOptions = useMemo(() => {
    if (!quizWord) return [];
    const distractors = langVocab
      .filter((v) => v.id !== quizWord.id)
      .slice(0, 3)
      .map((v) => v.meaning_vi);
    const list = [quizWord.meaning_vi, ...distractors];
    // Deterministic shuffle per index
    return list.sort((a, b) => ((a.length + quizIdx) % 5) - ((b.length + quizIdx) % 5));
  }, [quizWord, langVocab, quizIdx]);

  return (
    <div className="page-stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Từ vựng & Ôn tập SRS ({isEn ? 'Tiếng Anh' : 'Tiếng Trung'})</h1>
          <p className="page-subtitle">
            {dueQueue.length} từ đến hạn ôn / tổng {langVocab.length} từ {isEn ? 'Anh' : 'Trung'}
          </p>
        </div>
        <button type="button" className="btn btn-sm btn-accent" onClick={() => setAddOpen(true)}>
          <Plus size={15} />
          <span>Thêm từ</span>
        </button>
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`chip ${tab === 'browse' ? 'active' : ''}`}
          onClick={() => setTab('browse')}
        >
          Danh sách ({langVocab.length})
        </button>
        <button
          type="button"
          className={`chip ${tab === 'flashcard' ? 'active' : ''}`}
          onClick={() => setTab('flashcard')}
        >
          Flashcard SRS ({dueQueue.length})
        </button>
        <button
          type="button"
          className={`chip ${tab === 'quiz' ? 'active' : ''}`}
          onClick={() => setTab('quiz')}
        >
          Trắc nghiệm nhanh
        </button>
      </div>

      {tab === 'browse' && (
        <div className="stack-md">
          <div className="card stack-sm">
            <div className="row">
              <Search size={17} color="var(--text-muted)" />
              <input
                className="input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isEn ? 'Tìm từ, nghĩa, phiên âm IPA...' : 'Tìm chữ Hán, Pinyin, nghĩa...'}
              />
            </div>
            <div className="row-wrap">
              <select
                className="select"
                aria-label="Lọc theo chủ đề"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                style={{ width: 'auto', minWidth: 150, minHeight: 36, padding: '4px 10px' }}
              >
                <option value="all">Tất cả chủ đề</option>
                {(curriculum.topics as string[]).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={`chip ${onlyHard ? 'active' : ''}`}
                onClick={() => setOnlyHard((h) => !h)}
              >
                <Bookmark size={14} />
                <span>Chỉ từ khó</span>
              </button>
            </div>
          </div>

          <div className="stack-sm">
            {filtered.map((v) => {
              const rev = reviewMap.get(v.id);
              return (
                <div key={v.id} className="card stack-sm">
                  <div className="row-between" style={{ flexWrap: 'wrap' }}>
                    <div>
                      <span
                        className={isEn ? '' : 'zh-text'}
                        style={{ fontSize: 19, fontWeight: 800, marginRight: 8 }}
                      >
                        {v.term}
                      </span>
                      {v.pronunciation && <span className="card-meta">{v.pronunciation}</span>}
                    </div>
                    <div className="row-wrap">
                      <span className={`badge ${isEn ? 'badge-en' : 'badge-zh'}`}>{v.level}</span>
                      {rev?.status === 'mastered' && (
                        <span className="badge badge-success">Đã thuộc</span>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Đánh dấu từ khó"
                        onClick={() => handleToggleHard(v)}
                        style={{ color: v.is_hard ? 'var(--warning)' : 'var(--text-muted)' }}
                      >
                        <Bookmark size={16} fill={v.is_hard ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </div>
                  <div style={{ fontWeight: 600 }}>{v.meaning_vi}</div>
                  <div className="card-subtle stack-sm">
                    <div className={isEn ? '' : 'zh-text'} style={{ fontSize: 14 }}>
                      {v.example_sentence}
                    </div>
                    {v.example_pinyin && <div className="card-meta">{v.example_pinyin}</div>}
                    <div className="card-meta">{v.example_translation_vi}</div>
                  </div>
                  <div className="row-between" style={{ flexWrap: 'wrap' }}>
                    <span className="badge badge-neutral">{v.topic}</span>
                    <AudioButton
                      text={`${v.term}. ${v.example_sentence}`}
                      language={activeLanguage}
                      slowOption
                      voiceSettings={voiceSettings}
                      onWarning={onToast}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'flashcard' && (
        <div className="stack-md">
          {!currentCard ? (
            <div className="card empty-state">
              <CheckCircle2 size={32} color="var(--success)" />
              <div className="card-title">Tuyệt vời! Bạn đã ôn hết từ đến hạn hôm nay.</div>
              <p className="card-meta">Hãy chuyển sang trắc nghiệm nhanh hoặc thêm từ mới nhé.</p>
            </div>
          ) : (
            <>
              <div className="flashcard" onClick={() => setFlipped((f) => !f)}>
                <span className={`badge ${isEn ? 'badge-en' : 'badge-zh'}`}>
                  Còn {dueQueue.length} thẻ • {currentCard.level}
                </span>
                <div className={`flashcard-word ${isEn ? '' : 'zh-text'}`}>{currentCard.term}</div>
                {currentCard.pronunciation && (
                  <div className="card-meta" style={{ fontSize: 15 }}>
                    {currentCard.pronunciation}
                  </div>
                )}
                {!flipped ? (
                  <p className="card-meta" style={{ marginTop: 10 }}>
                    Chạm vào thẻ để lật xem nghĩa & ví dụ
                  </p>
                ) : (
                  <div className="stack-sm" style={{ marginTop: 8, width: '100%' }}>
                    <div className="divider" />
                    <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--active-accent)' }}>
                      {currentCard.meaning_vi}
                    </div>
                    <div className={isEn ? '' : 'zh-text'}>{currentCard.example_sentence}</div>
                    {currentCard.example_pinyin && (
                      <div className="card-meta">{currentCard.example_pinyin}</div>
                    )}
                    <div className="card-meta">{currentCard.example_translation_vi}</div>
                  </div>
                )}
              </div>

              <div className="row-between" style={{ flexWrap: 'wrap' }}>
                <AudioButton
                  text={currentCard.term}
                  language={activeLanguage}
                  slowOption
                  voiceSettings={voiceSettings}
                  onWarning={onToast}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => setFlipped((f) => !f)}
                >
                  <RotateCcw size={14} />
                  <span>{flipped ? 'Úp thẻ' : 'Lật thẻ'}</span>
                </button>
              </div>

              {flipped && (
                <div className="grid-2">
                  <button
                    type="button"
                    className="btn btn-danger-soft"
                    onClick={() => handleRateCard(1)}
                  >
                    Quên (Ôn lại)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleRateCard(3)}
                  >
                    Hơi khó
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleRateCard(4)}
                  >
                    Nhớ tốt
                  </button>
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={() => handleRateCard(5)}
                  >
                    Rất dễ
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'quiz' && quizWord && (
        <div className="card stack-md">
          <div className="row-between">
            <span className="badge badge-neutral">
              Câu {quizIdx + 1} • Đúng: {quizScore}
            </span>
            <AudioButton
              text={quizWord.term}
              language={activeLanguage}
              voiceSettings={voiceSettings}
              onWarning={onToast}
            />
          </div>
          <div className={`flashcard-word ${isEn ? '' : 'zh-text'}`} style={{ textAlign: 'center' }}>
            {quizWord.term}
          </div>
          {quizWord.pronunciation && (
            <div className="card-meta" style={{ textAlign: 'center' }}>
              {quizWord.pronunciation}
            </div>
          )}
          <div className="stack-sm">
            {quizOptions.map((opt, i) => {
              const isCorrect = opt === quizWord.meaning_vi;
              const cls =
                quizSelected === null
                  ? ''
                  : isCorrect
                  ? 'correct'
                  : quizSelected === i
                  ? 'wrong'
                  : '';
              return (
                <button
                  key={i}
                  type="button"
                  className={`option-btn ${cls}`}
                  disabled={quizSelected !== null}
                  onClick={() => {
                    setQuizSelected(i);
                    if (isCorrect) setQuizScore((s) => s + 1);
                  }}
                >
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
          {quizSelected !== null && (
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => {
                setQuizSelected(null);
                setQuizIdx((idx) => idx + 1);
              }}
            >
              Câu tiếp theo
            </button>
          )}
        </div>
      )}

      <Modal
        open={addOpen}
        title={`Thêm từ mới (${isEn ? 'Tiếng Anh' : 'Tiếng Trung'})`}
        subtitle="Từ mới sẽ tự động được đưa vào hàng đợi ôn tập SRS"
        onClose={() => setAddOpen(false)}
      >
        <div className="stack-sm">
          <input
            className="input"
            value={newTerm}
            onChange={(e) => setNewTerm(e.target.value)}
            placeholder={isEn ? 'Từ tiếng Anh (vd: accrual)' : 'Chữ Hán (vd: 报销)'}
          />
          <input
            className="input"
            value={newPron}
            onChange={(e) => setNewPron(e.target.value)}
            placeholder={isEn ? 'Phiên âm IPA (tùy chọn)' : 'Pinyin (vd: bàoxiāo)'}
          />
          <input
            className="input"
            value={newMeaning}
            onChange={(e) => setNewMeaning(e.target.value)}
            placeholder="Nghĩa tiếng Việt..."
          />
          <input
            className="input"
            value={newExample}
            onChange={(e) => setNewExample(e.target.value)}
            placeholder="Câu ví dụ (tùy chọn)"
          />
          <input
            className="input"
            value={newExampleVi}
            onChange={(e) => setNewExampleVi(e.target.value)}
            placeholder="Dịch câu ví dụ (tùy chọn)"
          />
          <select
            className="select"
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
          >
            {(curriculum.topics as string[]).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-accent btn-block" onClick={handleAddWord}>
            Lưu từ mới
          </button>
        </div>
      </Modal>
    </div>
  );
}
