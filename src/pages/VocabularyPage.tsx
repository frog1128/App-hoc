import { Bookmark, CheckCircle2, ChevronLeft, ChevronRight, Plus, RotateCcw, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import curriculum from '../data/curriculum.json';
import { EN_CEFR_LEVELS } from '../data/enVocabBank';
import type { LanguageCode, VocabItem, VocabReview, VoiceSettings } from '../types';
import { computeSm2, getActiveDB, isDue, logStudySession, makeDedupeKey, nowIso } from '../lib/db';
import { AudioButton } from '../components/AudioButton';
import { Modal } from '../components/Modal';

const PAGE_SIZE = 40;
const HSK_LEVELS = ['HSK1', 'HSK2', 'HSK3', 'HSK4', 'HSK5', 'HSK6'] as const;

interface VocabularyPageProps {
  activeLanguage: LanguageCode;
  initialLevel?: string;
  vocabList: VocabItem[];
  reviews: VocabReview[];
  voiceSettings: VoiceSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function VocabularyPage({
  activeLanguage,
  initialLevel = 'all',
  vocabList,
  reviews,
  voiceSettings,
  onRefresh,
  onToast,
}: VocabularyPageProps) {
  const isEn = activeLanguage === 'en';
  const [tab, setTab] = useState<'browse' | 'flashcard' | 'quiz'>('browse');
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>(initialLevel || 'all');
  const [topic, setTopic] = useState('all');
  const [onlyHard, setOnlyHard] = useState(false);
  const [page, setPage] = useState(1);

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
  const [newLevel, setNewLevel] = useState(isEn ? 'A2' : 'HSK2');

  // Sync level filter when navigating from EnglishPage roadmap or switching language
  useEffect(() => {
    const allowed: readonly string[] = isEn ? EN_CEFR_LEVELS : HSK_LEVELS;
    if (initialLevel && initialLevel !== 'all' && allowed.includes(initialLevel)) {
      setLevelFilter(initialLevel);
    } else {
      setLevelFilter('all');
    }
    setPage(1);
    setQuizIdx(0);
    setQuizSelected(null);
    setFlipped(false);
    setNewLevel(isEn ? 'A2' : 'HSK2');
  }, [activeLanguage, initialLevel, isEn]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
    setQuizIdx(0);
    setQuizSelected(null);
    setFlipped(false);
  }, [levelFilter, topic, onlyHard, search]);

  const langVocab = useMemo(
    () => vocabList.filter((v) => v.language === activeLanguage),
    [vocabList, activeLanguage]
  );

  const reviewMap = useMemo(() => {
    const m = new Map<string, VocabReview>();
    for (const r of reviews) m.set(r.vocabulary_id, r);
    return m;
  }, [reviews]);

  const availableLevels = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of langVocab) {
      counts.set(v.level, (counts.get(v.level) ?? 0) + 1);
    }
    const ordered = isEn ? [...EN_CEFR_LEVELS] : [...HSK_LEVELS];
    return ordered
      .filter((lv) => (counts.get(lv) ?? 0) > 0)
      .map((lv) => ({ level: lv, count: counts.get(lv) ?? 0 }));
  }, [langVocab, isEn]);

  const scopedVocab = useMemo(() => {
    return langVocab.filter((v) => {
      if (levelFilter !== 'all' && v.level !== levelFilter) return false;
      if (topic !== 'all' && v.topic !== topic) return false;
      if (onlyHard && !v.is_hard) return false;
      return true;
    });
  }, [langVocab, levelFilter, topic, onlyHard]);

  const dueQueue = useMemo(() => {
    const dueReviewed: VocabItem[] = [];
    const unreviewed: VocabItem[] = [];
    for (const v of scopedVocab) {
      const r = reviewMap.get(v.id);
      if (!r || r.status === 'new') {
        unreviewed.push(v);
      } else if (isDue(r.next_review_at)) {
        dueReviewed.push(v);
      }
    }
    return [...dueReviewed, ...unreviewed];
  }, [scopedVocab, reviewMap]);

  const dueReviewedCount = useMemo(() => {
    let cnt = 0;
    for (const v of scopedVocab) {
      const r = reviewMap.get(v.id);
      if (r && r.status !== 'new' && isDue(r.next_review_at)) cnt += 1;
    }
    return cnt;
  }, [scopedVocab, reviewMap]);

  const masteredInScopeCount = useMemo(() => {
    let cnt = 0;
    for (const v of scopedVocab) {
      if (reviewMap.get(v.id)?.status === 'mastered') cnt += 1;
    }
    return cnt;
  }, [scopedVocab, reviewMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return scopedVocab;
    return scopedVocab.filter(
      (v) =>
        v.term.toLowerCase().includes(q) ||
        v.meaning_vi.toLowerCase().includes(q) ||
        (v.pronunciation ?? '').toLowerCase().includes(q) ||
        (v.word_type ?? '').toLowerCase().includes(q)
    );
  }, [scopedVocab, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageItems = useMemo(
    () => filtered.slice(pageStart, pageStart + PAGE_SIZE),
    [filtered, pageStart]
  );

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
    await db.vocabulary.put({
      ...v,
      dedupe_key: v.dedupe_key || makeDedupeKey(v.language, v.term),
      is_hard: !v.is_hard,
    });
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
      level: newLevel,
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
    onToast(`Đã thêm từ “${item.term}” (${item.level}) vào kho SRS!`);
  };

  const quizPool = scopedVocab.length >= 4 ? scopedVocab : langVocab;
  const quizWord = quizPool[quizIdx % Math.max(1, quizPool.length)];
  const quizOptions = useMemo(() => {
    if (!quizWord || quizPool.length === 0) return [];
    const seen = new Set<string>([quizWord.meaning_vi]);
    const distractors: string[] = [];
    const n = quizPool.length;
    const step = n > 17 ? 17 : 1;
    let cursor = (quizIdx * 7 + 3) % n;
    for (let tried = 0; tried < n && distractors.length < 3; tried++) {
      const candidate = quizPool[cursor];
      if (candidate.id !== quizWord.id && !seen.has(candidate.meaning_vi)) {
        seen.add(candidate.meaning_vi);
        distractors.push(candidate.meaning_vi);
      }
      cursor = (cursor + step) % n;
    }
    const list = [quizWord.meaning_vi, ...distractors];
    // Deterministic permutation per question index
    return list
      .map((text, idx) => ({
        text,
        key: ((text.charCodeAt(0) + text.length * 13 + quizIdx * 31 + idx * 7) % 997),
      }))
      .sort((a, b) => a.key - b.key)
      .map((x) => x.text);
  }, [quizWord, quizPool, quizIdx]);

  const openAddModal = () => {
    if (levelFilter !== 'all') setNewLevel(levelFilter);
    setAddOpen(true);
  };

  return (
    <div className="page-stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Từ vựng & Ôn tập SRS ({isEn ? 'Tiếng Anh' : 'Tiếng Trung'})</h1>
          <p className="page-subtitle">
            {scopedVocab.length.toLocaleString('vi-VN')} từ
            {levelFilter !== 'all' ? ` cấp ${levelFilter}` : ` / tổng ${langVocab.length.toLocaleString('vi-VN')} từ ${isEn ? 'Anh (A1–C2)' : 'Trung'}`}
            {masteredInScopeCount > 0 ? ` • Đã thuộc ${masteredInScopeCount}` : ''}
            {dueReviewedCount > 0 ? ` • ${dueReviewedCount} từ đến hạn ôn` : ''}
          </p>
        </div>
        <button type="button" className="btn btn-sm btn-accent" onClick={openAddModal}>
          <Plus size={15} />
          <span>Thêm từ</span>
        </button>
      </div>

      {/* CEFR / HSK Level Selector Chips */}
      <div className="chip-row">
        <button
          type="button"
          className={`chip ${levelFilter === 'all' ? 'active' : ''}`}
          onClick={() => setLevelFilter('all')}
        >
          Tất cả ({langVocab.length.toLocaleString('vi-VN')})
        </button>
        {availableLevels.map((lv) => (
          <button
            key={lv.level}
            type="button"
            className={`chip ${levelFilter === lv.level ? 'active' : ''}`}
            onClick={() => setLevelFilter(lv.level)}
          >
            {lv.level} ({lv.count.toLocaleString('vi-VN')})
          </button>
        ))}
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`chip ${tab === 'browse' ? 'active' : ''}`}
          onClick={() => setTab('browse')}
        >
          Danh sách ({filtered.length.toLocaleString('vi-VN')})
        </button>
        <button
          type="button"
          className={`chip ${tab === 'flashcard' ? 'active' : ''}`}
          onClick={() => setTab('flashcard')}
        >
          Flashcard SRS ({dueQueue.length.toLocaleString('vi-VN')})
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
                placeholder={isEn ? 'Tìm từ, nghĩa, phiên âm IPA, loại từ...' : 'Tìm chữ Hán, Pinyin, nghĩa...'}
              />
            </div>
            <div className="row-wrap">
              <select
                className="select"
                aria-label="Lọc theo chủ đề"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                style={{ width: 'auto', minWidth: 160, minHeight: 36, padding: '4px 10px' }}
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
              {(levelFilter !== 'all' || topic !== 'all' || onlyHard || search.trim() !== '') && (
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    setLevelFilter('all');
                    setTopic('all');
                    setOnlyHard(false);
                    setSearch('');
                  }}
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="card empty-state">
              <div className="card-title">Không tìm thấy từ vựng phù hợp</div>
              <p className="card-meta">Thử đổi từ khóa tìm kiếm, cấp độ hoặc chủ đề khác nhé.</p>
            </div>
          ) : (
            <>
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span className="card-meta">
                  Hiển thị {(pageStart + 1).toLocaleString('vi-VN')}–
                  {Math.min(pageStart + PAGE_SIZE, filtered.length).toLocaleString('vi-VN')} /{' '}
                  {filtered.length.toLocaleString('vi-VN')} từ
                </span>
                {totalPages > 1 && (
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      disabled={safePage <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <ChevronLeft size={14} />
                      <span>Trước</span>
                    </button>
                    <span className="badge badge-neutral">
                      Trang {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      disabled={safePage >= totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(totalPages, p + 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <span>Sau</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )}
              </div>

              <div className="stack-sm">
                {pageItems.map((v) => {
                  const rev = reviewMap.get(v.id);
                  return (
                    <div key={v.id} className="card stack-sm">
                      <div className="row-between" style={{ flexWrap: 'wrap' }}>
                        <div className="row-wrap" style={{ alignItems: 'baseline', gap: 8 }}>
                          <span
                            className={isEn ? '' : 'zh-text'}
                            style={{ fontSize: 19, fontWeight: 800 }}
                          >
                            {v.term}
                          </span>
                          {v.pronunciation && <span className="card-meta">{v.pronunciation}</span>}
                          {v.word_type && <span className="badge badge-neutral">{v.word_type}</span>}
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
                        {v.example_translation_vi && (
                          <div className="card-meta">{v.example_translation_vi}</div>
                        )}
                      </div>
                      {(v.synonyms && v.synonyms.length > 0) && (
                        <div className="card-meta">
                          <strong>Đồng nghĩa:</strong> {v.synonyms.join(', ')}
                        </div>
                      )}
                      {(v.collocations && v.collocations.length > 0) && (
                        <div className="card-meta">
                          <strong>Cụm từ hay dùng:</strong> {v.collocations.join(' • ')}
                        </div>
                      )}
                      {v.common_mistake_vi && (
                        <div className="card-meta" style={{ color: 'var(--warning)' }}>
                          <strong>Lưu ý:</strong> {v.common_mistake_vi}
                        </div>
                      )}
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

              {totalPages > 1 && (
                <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    disabled={safePage <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    <ChevronLeft size={14} />
                    <span>Trang trước</span>
                  </button>
                  <span className="card-meta">
                    Trang {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    <span>Trang sau</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'flashcard' && (
        <div className="stack-md">
          {!currentCard ? (
            <div className="card empty-state">
              <CheckCircle2 size={32} color="var(--success)" />
              <div className="card-title">Tuyệt vời! Bạn đã ôn hết từ trong bộ lọc hiện tại.</div>
              <p className="card-meta">Hãy chọn cấp độ khác, chuyển sang trắc nghiệm nhanh hoặc thêm từ mới nhé.</p>
            </div>
          ) : (
            <>
              <div className="flashcard" onClick={() => setFlipped((f) => !f)}>
                <span className={`badge ${isEn ? 'badge-en' : 'badge-zh'}`}>
                  Còn {dueQueue.length.toLocaleString('vi-VN')} thẻ • {currentCard.level}
                  {currentCard.word_type ? ` • ${currentCard.word_type}` : ''}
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
                    {currentCard.example_translation_vi && (
                      <div className="card-meta">{currentCard.example_translation_vi}</div>
                    )}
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
              Câu {quizIdx + 1} • Đúng: {quizScore} • {quizWord.level}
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
              {quizWord.word_type ? ` (${quizWord.word_type})` : ''}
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
          <div className="grid-2">
            <select
              className="select"
              aria-label="Cấp độ"
              value={newLevel}
              onChange={(e) => setNewLevel(e.target.value)}
            >
              {(isEn ? EN_CEFR_LEVELS : HSK_LEVELS).map((lv) => (
                <option key={lv} value={lv}>
                  Cấp {lv}
                </option>
              ))}
            </select>
            <select
              className="select"
              aria-label="Chủ đề"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
            >
              {(curriculum.topics as string[]).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="btn btn-accent btn-block" onClick={handleAddWord}>
            Lưu từ mới
          </button>
        </div>
      </Modal>
    </div>
  );
}
