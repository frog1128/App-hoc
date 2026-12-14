import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Mic,
  MicOff,
  Send,
  Settings,
  Sparkles,
  Timer,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import curriculum from '../data/curriculum.json';
import type {
  AppSettings,
  CorrectionMode,
  ErrorLogEntry,
  LanguageCode,
  LearningLevel,
  RouteId,
  SpeakingDrill,
  SpeakingSessionRecord,
} from '../types';
import {
  buildAiTutorPrompt,
  checkTextOffline,
  parseAiSessionReport,
  type OfflineCheckResult,
} from '../lib/checker';
import { getActiveDB, logStudySession, logWeaknessError, nowIso } from '../lib/db';
import { labelErrorCategory, labelSpeakingMode, labelSubtype } from '../lib/labels';
import { getVoicesForLanguage, speakText, startSpeechRecognition } from '../lib/speech';
import { AudioButton } from '../components/AudioButton';

interface SpeakingPageProps {
  activeLanguage: LanguageCode;
  settings: AppSettings;
  levels: LearningLevel[];
  errors: ErrorLogEntry[];
  speakingHistory: SpeakingSessionRecord[];
  onNavigate: (route: RouteId) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const MODES = [
  { id: 'role_play', label: 'Role Play (Nhập vai tình huống)' },
  { id: 'free_conversation', label: 'Free Conversation (Hội thoại tự do)' },
  { id: 'rapid_response', label: 'Rapid Response (Phản xạ nhanh)' },
  { id: 'shadowing', label: 'Shadowing (Nhại giọng theo mẫu)' },
  { id: 'debate', label: 'Debate (Thảo luận & Tranh luận)' },
];

export function SpeakingPage({
  activeLanguage,
  settings,
  levels,
  errors,
  speakingHistory,
  onNavigate,
  onRefresh,
  onToast,
}: SpeakingPageProps) {
  const isEn = activeLanguage === 'en';
  const [tab, setTab] = useState<'chatgpt' | 'offline' | 'proxy' | 'reports'>('chatgpt');

  // Tab 1 state
  const aiTopics = curriculum.aiTopics as Array<{ id: string; title: string; domain: string }>;
  const [mode, setMode] = useState('role_play');
  const [correctionMode, setCorrectionMode] = useState<CorrectionMode>(
    settings.default_correction_mode || 'balanced'
  );
  const [topicId, setTopicId] = useState(aiTopics[0]?.id ?? '');
  const [rapidSeconds, setRapidSeconds] = useState(5);

  // Bước 2 Report parser state
  const [rawReport, setRawReport] = useState('');
  const [manualOrig, setManualOrig] = useState('');
  const [manualCorr, setManualCorr] = useState('');
  const [manualExp, setManualExp] = useState('');
  const [manualVocab, setManualVocab] = useState('');
  const [sessionMinutes, setSessionMinutes] = useState(8);

  // Tab 2 Offline Speaking state
  const drills = (isEn ? curriculum.enSpeaking : curriculum.zhSpeaking) as SpeakingDrill[];
  const [selectedDrillId, setSelectedDrillId] = useState(drills[0]?.id ?? '');
  const [offlineInput, setOfflineInput] = useState('');
  const [offlineResult, setOfflineResult] = useState<OfflineCheckResult | null>(null);
  const [isListeningMic, setIsListeningMic] = useState(false);
  const stopMicRef = useRef<(() => void) | null>(null);
  const [showSupportText, setShowSupportText] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [offlineTurns, setOfflineTurns] = useState(0);
  const [offlineMistakes, setOfflineMistakes] = useState<
    Array<{ original: string; corrected: string; explanation_vi: string }>
  >([]);

  // Voice quick-picker
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceSettings, setVoiceSettings] = useState(settings.voice);

  // Tab 3 Proxy chat state
  const [proxyMsg, setProxyMsg] = useState('');
  const [proxyReply, setProxyReply] = useState('');
  const [proxyLoading, setProxyLoading] = useState(false);

  // Reset language-scoped state cleanly when switching Anh <-> Trung
  useEffect(() => {
    const nextDrills = (activeLanguage === 'en'
      ? curriculum.enSpeaking
      : curriculum.zhSpeaking) as SpeakingDrill[];
    setSelectedDrillId(nextDrills[0]?.id ?? '');
    setOfflineInput('');
    setOfflineResult(null);
    setOfflineTurns(0);
    setOfflineMistakes([]);
    setCountdown(null);
  }, [activeLanguage]);

  useEffect(() => {
    setVoiceSettings(settings.voice);
  }, [settings.voice]);

  useEffect(() => {
    const load = () => setVoices(getVoicesForLanguage(activeLanguage));
    load();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = load;
    }
  }, [activeLanguage]);

  useEffect(() => {
    if (countdown === null || countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => window.clearTimeout(t);
  }, [countdown]);

  const currentLevel =
    levels.find((l) => l.language === activeLanguage && l.skill === 'speaking')?.level ??
    (isEn ? 'A1' : 'HSK1');

  const topErrors = useMemo(
    () =>
      errors
        .filter((e) => e.language === activeLanguage && !e.resolved)
        .sort((a, b) => b.occurrences - a.occurrences)
        .slice(0, 5),
    [errors, activeLanguage]
  );

  const selectedTopic = aiTopics.find((t) => t.id === topicId) ?? aiTopics[0];
  const promptText = useMemo(
    () =>
      buildAiTutorPrompt({
        language: activeLanguage,
        level: currentLevel,
        mode,
        correctionMode,
        scenarioTitle: selectedTopic?.title ?? 'Giao tiếp công việc hàng ngày',
        rapidSeconds,
        topErrors,
      }),
    [activeLanguage, currentLevel, mode, correctionMode, selectedTopic, rapidSeconds, topErrors]
  );

  const langReports = useMemo(
    () =>
      speakingHistory
        .filter((r) => r.language === activeLanguage)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [speakingHistory, activeLanguage]
  );

  const currentDrill = drills.find((d) => d.id === selectedDrillId) ?? drills[0];

  const handleSaveVoicePref = async (patch: Partial<AppSettings['voice']>) => {
    const nextVoice = { ...voiceSettings, ...patch };
    setVoiceSettings(nextVoice);
    const db = getActiveDB();
    await db.app_settings.put({ ...settings, voice: nextVoice, updated_at: nowIso() });
    await onRefresh();
  };

  const handleTestVoice = () => {
    const sample = isEn
      ? 'Good morning! Could you please send me the updated invoice? Thanks so much, I really appreciate your help!'
      : '早上好！请问，这张发票可以今天发给我吗？非常感谢你的帮忙！';
    speakText(sample, {
      language: activeLanguage,
      voiceSettings,
      onEnd: () => {},
    });
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      onToast('Đã sao chép Prompt gia sư! Mở ChatGPT Voice Mode và dán ngay nhé.');
    } catch {
      onToast('Không thể truy cập clipboard tự động. Hãy chọn và sao chép trực tiếp khung Prompt.');
    }
  };

  const handleSaveAiReport = async () => {
    const hasRaw = rawReport.trim().length > 0;
    const hasManual = manualOrig.trim().length > 0 && manualCorr.trim().length > 0;
    const hasVocab = manualVocab.trim().length > 0;

    if (!hasRaw && !hasManual && !hasVocab) {
      onToast('Vui lòng dán báo cáo từ AI hoặc nhập ít nhất 1 lỗi / từ mới trước khi lưu.');
      return;
    }

    const parsed = parseAiSessionReport(rawReport);
    const mistakes = [...parsed.mistakes];

    if (hasManual) {
      mistakes.push({
        original: manualOrig.trim(),
        corrected: manualCorr.trim(),
        explanation_vi: manualExp.trim() || 'Lỗi ghi nhận thủ công từ buổi luyện nói.',
      });
    }

    // Validate malformed raw input if user pasted text but nothing parsed and no manual entry
    if (hasRaw && mistakes.length === 0 && parsed.vocab.length === 0 && !hasVocab) {
      onToast(
        'Chưa nhận diện được lỗi theo mẫu (Câu gốc: ... / Câu đúng: ...). Hãy kiểm tra lại định dạng hoặc nhập ở ô thủ công.'
      );
      return;
    }

    const vocabList = Array.from(
      new Set([
        ...parsed.vocab,
        ...manualVocab
          .split(/[,;、]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ])
    );

    const db = getActiveDB();
    for (const m of mistakes) {
      await logWeaknessError(
        {
          language: activeLanguage,
          skill: 'speaking',
          category: 'Speaking',
          original_sentence: m.original,
          corrected_sentence: m.corrected,
          explanation_vi: m.explanation_vi,
        },
        db
      );
    }

    const record: SpeakingSessionRecord = {
      id: `spk-${Date.now()}`,
      language: activeLanguage,
      mode,
      correction_mode: correctionMode,
      ai_method: 'external_chatgpt',
      scenario_title: selectedTopic?.title ?? 'Luyện nói với AI Tutor',
      duration_minutes: Math.max(1, sessionMinutes),
      turns_count: Math.max(4, mistakes.length * 2 + 4),
      mistakes,
      new_vocabulary: vocabList,
      summary_vi: parsed.summary_vi || 'Đã hoàn thành buổi luyện nói cùng ChatGPT Voice.',
      created_at: nowIso(),
    };

    await db.speaking_history.put(record);
    await logStudySession(
      {
        language: activeLanguage,
        skill: 'speaking',
        duration_minutes: Math.max(1, sessionMinutes),
        note: `Luyện nói AI: ${record.scenario_title}`,
      },
      db
    );

    setRawReport('');
    setManualOrig('');
    setManualCorr('');
    setManualExp('');
    setManualVocab('');
    await onRefresh();
    setTab('reports');
    onToast(`Đã lưu báo cáo (${mistakes.length} lỗi đồng bộ sang Điểm yếu)!`);
  };

  const handleToggleMic = () => {
    if (isListeningMic) {
      stopMicRef.current?.();
      setIsListeningMic(false);
      return;
    }
    setIsListeningMic(true);
    stopMicRef.current = startSpeechRecognition(
      activeLanguage,
      (transcript) => {
        setOfflineInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      },
      (err) => onToast(err),
      () => setIsListeningMic(false)
    );
  };

  const handleCheckOffline = async () => {
    if (!offlineInput.trim()) {
      onToast('Hãy nói hoặc gõ câu trả lời của bạn trước khi kiểm tra.');
      return;
    }
    const res = checkTextOffline(offlineInput, activeLanguage);
    setOfflineResult(res);
    setOfflineTurns((t) => t + 1);

    // Sync ONLY substantive grammar/vocab/structure issues (never punctuation-only overwriting grammar)
    if (res.issues.length > 0) {
      const db = getActiveDB();
      for (const issue of res.issues) {
        if (issue.syncable) {
          await logWeaknessError(
            {
              language: activeLanguage,
              skill: 'speaking',
              category: issue.category,
              original_sentence: issue.original,
              corrected_sentence: issue.corrected,
              explanation_vi: issue.explanation_vi,
            },
            db
          );
        }
      }
      setOfflineMistakes((prev) => [
        ...prev,
        ...res.issues.map((i) => ({
          original: i.original,
          corrected: i.corrected,
          explanation_vi: i.explanation_vi,
        })),
      ]);
      await onRefresh();
      onToast(`Phát hiện ${res.issues.length} lỗi diễn đạt và đã lưu vào Điểm yếu.`);
    } else {
      onToast('Câu trả lời rõ ràng, tự nhiên và không vi phạm các lỗi phổ biến!');
    }
  };

  const handleCompleteOfflineSession = async () => {
    if (offlineTurns === 0) {
      onToast('Hãy thực hành và kiểm tra ít nhất 1 câu trả lời trước khi lưu phiên.');
      return;
    }
    const db = getActiveDB();
    const duration = Math.max(2, Math.min(20, offlineTurns * 2));
    const record: SpeakingSessionRecord = {
      id: `spk-off-${Date.now()}`,
      language: activeLanguage,
      mode: currentDrill?.drill_type ?? 'offline_practice',
      correction_mode: correctionMode,
      ai_method: 'offline_practice',
      scenario_title: currentDrill?.title ?? 'Luyện nói Offline',
      duration_minutes: duration,
      turns_count: offlineTurns,
      mistakes: offlineMistakes,
      new_vocabulary: [],
      summary_vi: `Hoàn thành ${offlineTurns} lượt thực hành Offline (${offlineMistakes.length} lỗi cần lưu ý).`,
      created_at: nowIso(),
    };
    await db.speaking_history.put(record);
    await logStudySession(
      {
        language: activeLanguage,
        skill: 'speaking',
        duration_minutes: duration,
        note: `Luyện nói Offline: ${record.scenario_title}`,
      },
      db
    );
    setOfflineTurns(0);
    setOfflineMistakes([]);
    await onRefresh();
    setTab('reports');
    onToast(`Đã lưu buổi luyện nói Offline (+${duration} phút) vào Báo cáo!`);
  };

  const handleDeleteReport = async (id: string) => {
    const db = getActiveDB();
    await db.speaking_history.delete(id);
    await onRefresh();
    onToast('Đã xóa báo cáo buổi học.');
  };

  const handleSendProxy = async () => {
    if (!settings.ai_proxy_enabled) {
      onToast('Phương thức B đang TẮT (0 đồng). Hãy bật trong Cài đặt nếu bạn đã cấu hình OPENAI_API_KEY.');
      return;
    }
    if (!proxyMsg.trim()) return;
    setProxyLoading(true);
    try {
      const res = await fetch(settings.ai_proxy_path || '/api/ai-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemPrompt: promptText, userMessage: proxyMsg }),
      });
      const data = (await res.json()) as { ok?: boolean; reply?: string; error?: string };
      if (!res.ok || !data.ok) {
        onToast(data.error || 'Chưa cấu hình OPENAI_API_KEY trên Cloudflare Worker.');
      } else {
        setProxyReply(data.reply || '');
        if (data.reply) {
          speakText(data.reply, { language: activeLanguage, voiceSettings });
        }
      }
    } catch {
      onToast('Không thể kết nối Backend Proxy.');
    } finally {
      setProxyLoading(false);
    }
  };

  const dynamicDrillTitle = (drill: SpeakingDrill) => {
    if (drill.drill_type === 'rapid_response') {
      return drill.title.replace(/\b\d+\s*giây\b/i, `${rapidSeconds} giây`);
    }
    return drill.title;
  };

  return (
    <div className="page-stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Luyện Nói với AI Tutor</h1>
          <p className="page-subtitle">
            Giọng đọc biểu cảm có ngắt nghỉ tự nhiên + ChatGPT Voice 0đ & Luyện Offline
          </p>
        </div>
        <span className={`badge ${isEn ? 'badge-en' : 'badge-zh'}`}>
          {isEn ? `Tiếng Anh • ${currentLevel}` : `Tiếng Trung • ${currentLevel}`}
        </span>
      </div>

      {/* Expressive Voice Quick Bar */}
      <div className="card stack-sm">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div className="row">
            <Volume2 size={17} color="var(--active-accent)" />
            <strong style={{ fontSize: 14 }}>Giọng đọc AI biểu cảm (Ngắt nghỉ theo ngữ cảnh)</strong>
          </div>
          <div className="row-wrap">
            <label className="row" style={{ fontSize: 12.5, gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={voiceSettings.expressive_mode}
                onChange={(e) => handleSaveVoicePref({ expressive_mode: e.target.checked })}
              />
              <span>Ngắt nhịp tự nhiên</span>
            </label>
            <button type="button" className="btn btn-sm btn-soft" onClick={handleTestVoice}>
              Nghe thử giọng
            </button>
          </div>
        </div>
        <div className="grid-2-responsive">
          <div className="field-group">
            <label className="field-label" htmlFor="voice-select">
              Giọng đọc ưu tiên ({isEn ? 'Tiếng Anh' : 'Tiếng Trung'})
            </label>
            <select
              id="voice-select"
              className="select"
              value={isEn ? voiceSettings.en_voice_name : voiceSettings.zh_voice_name}
              onChange={(e) =>
                handleSaveVoicePref(
                  isEn ? { en_voice_name: e.target.value } : { zh_voice_name: e.target.value }
                )
              }
            >
              <option value="">Tự động chọn giọng Neural / Siri tự nhiên nhất</option>
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="voice-rate">
              Tốc độ nói: {voiceSettings.default_rate.toFixed(2)}x
            </label>
            <input
              id="voice-rate"
              type="range"
              min={0.75}
              max={1.15}
              step={0.05}
              value={voiceSettings.default_rate}
              onChange={(e) => handleSaveVoicePref({ default_rate: Number(e.target.value) })}
              style={{ width: '100%', accentColor: 'var(--active-accent)', minHeight: 38 }}
            />
          </div>
        </div>
      </div>

      {/* Wrapped 4-tab bar — never clips on desktop or mobile */}
      <div className="chip-row" role="tablist" aria-label="Chế độ luyện nói">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'chatgpt'}
          className={`chip ${tab === 'chatgpt' ? 'active' : ''}`}
          onClick={() => setTab('chatgpt')}
        >
          Phương thức A: ChatGPT (0đ)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'offline'}
          className={`chip ${tab === 'offline' ? 'active' : ''}`}
          onClick={() => setTab('offline')}
        >
          Luyện nói Offline
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'proxy'}
          className={`chip ${tab === 'proxy' ? 'active' : ''}`}
          onClick={() => setTab('proxy')}
        >
          Phương thức B: API
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'reports'}
          className={`chip ${tab === 'reports' ? 'active' : ''}`}
          onClick={() => setTab('reports')}
        >
          Báo cáo buổi học ({langReports.length})
        </button>
      </div>

      {tab === 'chatgpt' && (
        <div className="stack-md">
          <div className="card stack-md">
            <div className="grid-2-responsive">
              <div className="field-group">
                <label className="field-label" htmlFor="spk-mode">
                  Chế độ hội thoại
                </label>
                <select
                  id="spk-mode"
                  className="select"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  {MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="spk-corr">
                  Mức độ sửa lỗi
                </label>
                <select
                  id="spk-corr"
                  className="select"
                  value={correctionMode}
                  onChange={(e) => setCorrectionMode(e.target.value as CorrectionMode)}
                >
                  <option value="strict">Strict Correction (Sửa kỹ từng lỗi)</option>
                  <option value="balanced">Balanced Correction (Cân bằng)</option>
                  <option value="fluency">Fluency First (Ưu tiên trôi chảy)</option>
                </select>
              </div>
            </div>

            <div className="grid-2-responsive">
              <div className="field-group">
                <label className="field-label" htmlFor="spk-topic">
                  Tình huống / Chủ đề
                </label>
                <select
                  id="spk-topic"
                  className="select"
                  value={topicId}
                  onChange={(e) => setTopicId(e.target.value)}
                >
                  {aiTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.domain})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="spk-rapid">
                  Nhịp phản xạ nhanh (Rapid Response)
                </label>
                <select
                  id="spk-rapid"
                  className="select"
                  value={rapidSeconds}
                  onChange={(e) => setRapidSeconds(Number(e.target.value))}
                >
                  <option value={3}>3 giây / lượt (Nâng cao)</option>
                  <option value={5}>5 giây / lượt (Tiêu chuẩn)</option>
                  <option value={10}>10 giây / lượt (Mới bắt đầu)</option>
                </select>
              </div>
            </div>

            {/* Fixed blue instruction banner: single flex-1 paragraph container so inline <strong> never splits into columns */}
            <div className="banner banner-info">
              <Sparkles size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div className="banner-body">
                <strong>Cách dùng trên iPhone / PC (0đ):</strong> Bấm <strong>Sao chép Prompt</strong> bên dưới → mở app{' '}
                <strong>ChatGPT Voice Mode</strong> và dán vào → nói chuyện trực tiếp. Cuối buổi nói{' '}
                <strong>“KẾT THÚC BUỔI HỌC”</strong> để ChatGPT xuất danh sách lỗi rồi dán vào <strong>Bước 2</strong> bên dưới.
              </div>
            </div>

            <div className="prompt-box">{promptText}</div>

            <button type="button" className="btn btn-accent btn-block" onClick={handleCopyPrompt}>
              <Copy size={16} />
              <span>Sao chép Prompt cho ChatGPT</span>
            </button>
          </div>

          <div className="card stack-md">
            <div>
              <h2 className="card-title">Bước 2: Dán báo cáo buổi học từ AI & đồng bộ Điểm yếu</h2>
              <p className="card-meta">
                App sẽ tự bóc tách các dòng Câu gốc / Câu đúng / Giải thích và đưa vào kho Điểm yếu để ôn SRS
              </p>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="ai-report-raw">
                Dán toàn bộ báo cáo cuối buổi từ ChatGPT
              </label>
              <textarea
                id="ai-report-raw"
                className="textarea"
                value={rawReport}
                onChange={(e) => setRawReport(e.target.value)}
                placeholder={
                  isEn
                    ? 'Câu gốc: I very like my job.\nCâu đúng: I really like my job.\nGiải thích: Không dùng "very" trước "like".\nTừ vựng mới: reconcile, follow up on'
                    : 'Câu gốc: 我是很忙。\nCâu đúng: 我很忙。\nGiải thích: Câu tính từ tiếng Trung không dùng 是 trước 很.\nTừ vựng mới: 发票, 会计, 对账'
                }
              />
            </div>

            <div className="card-subtle stack-sm">
              <div style={{ fontSize: 13, fontWeight: 700 }}>Hoặc thêm nhanh 1 lỗi thủ công</div>
              <div className="grid-2-responsive">
                <input
                  className="input"
                  value={manualOrig}
                  onChange={(e) => setManualOrig(e.target.value)}
                  placeholder={isEn ? 'Câu gốc nói sai...' : 'Câu tiếng Trung nói sai...'}
                />
                <input
                  className="input"
                  value={manualCorr}
                  onChange={(e) => setManualCorr(e.target.value)}
                  placeholder={isEn ? 'Câu sửa đúng...' : 'Câu tiếng Trung chuẩn...'}
                />
              </div>
              <input
                className="input"
                value={manualExp}
                onChange={(e) => setManualExp(e.target.value)}
                placeholder="Giải thích ngắn gọn bằng tiếng Việt (tùy chọn)"
              />
            </div>

            <div className="grid-2-responsive">
              <div className="field-group">
                <label className="field-label" htmlFor="spk-new-vocab">
                  Từ vựng mới (phân tách bằng dấu phẩy)
                </label>
                <input
                  id="spk-new-vocab"
                  className="input"
                  value={manualVocab}
                  onChange={(e) => setManualVocab(e.target.value)}
                  placeholder={isEn ? 'vd: reconcile, remittance, discrepancy' : 'vd: 发票, 报销, 对账'}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="spk-duration">
                  Thời lượng buổi nói (phút)
                </label>
                <input
                  id="spk-duration"
                  type="number"
                  min={1}
                  max={120}
                  className="input"
                  value={sessionMinutes}
                  onChange={(e) => setSessionMinutes(Number(e.target.value))}
                />
              </div>
            </div>

            <button type="button" className="btn btn-primary btn-block" onClick={handleSaveAiReport}>
              <CheckCircle2 size={16} />
              <span>Lưu báo cáo buổi học & đồng bộ My Weakness</span>
            </button>
          </div>
        </div>
      )}

      {tab === 'offline' && (
        <div className="stack-md">
          <div className="chip-row">
            {drills.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`chip ${d.id === currentDrill?.id ? 'active' : ''}`}
                onClick={() => {
                  setSelectedDrillId(d.id);
                  setOfflineInput('');
                  setOfflineResult(null);
                  setCountdown(null);
                }}
              >
                {d.level} • {labelSubtype(d.drill_type)}
              </button>
            ))}
          </div>

          {currentDrill && (
            <div className="card stack-md">
              <div className="row-between" style={{ flexWrap: 'wrap' }}>
                <div>
                  <h2 className="card-title">{dynamicDrillTitle(currentDrill)}</h2>
                  <p className="card-meta">{currentDrill.scenario_vi}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => setShowSupportText((s) => !s)}
                >
                  {showSupportText ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{showSupportText ? 'Ẩn gợi ý/dịch' : 'Hiện gợi ý/dịch'}</span>
                </button>
              </div>

              {currentDrill.drill_type === 'rapid_response' && (
                <div className="banner banner-warning">
                  <Timer size={18} style={{ flexShrink: 0 }} />
                  <div className="banner-body row-between" style={{ flexWrap: 'wrap' }}>
                    <span>
                      {countdown === null
                        ? `Bấm bắt đầu đếm ngược ${rapidSeconds} giây và trả lời ngay!`
                        : countdown > 0
                        ? `Còn ${countdown} giây — Hãy nói ngay câu trả lời của bạn!`
                        : 'Hết giờ! Hãy kiểm tra lại câu trả lời của bạn.'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => setCountdown(rapidSeconds)}
                    >
                      Đếm {rapidSeconds}s
                    </button>
                  </div>
                </div>
              )}

              <div className="stack-sm">
                {currentDrill.lines.map((line, i) => (
                  <div key={i} className="card-subtle stack-sm">
                    <div className="row-between" style={{ flexWrap: 'wrap' }}>
                      <span className={`badge ${isEn ? 'badge-en' : 'badge-zh'}`}>{line.speaker}</span>
                      <AudioButton
                        text={line.text}
                        language={activeLanguage}
                        slowOption
                        voiceSettings={voiceSettings}
                        onWarning={onToast}
                      />
                    </div>
                    <div className={isEn ? '' : 'zh-text'} style={{ fontSize: 16, fontWeight: 600 }}>
                      {line.text}
                    </div>
                    {showSupportText && (
                      <>
                        {line.pinyin && <div className="card-meta">{line.pinyin}</div>}
                        <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                          {line.translation_vi}
                        </div>
                        {line.hint_vi && (
                          <div style={{ fontSize: 12.5, color: 'var(--active-accent)' }}>
                            {line.hint_vi}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="offline-answer">
                  Câu trả lời của bạn (Nói bằng Micro hoặc gõ trực tiếp)
                </label>
                <textarea
                  id="offline-answer"
                  className="textarea"
                  value={offlineInput}
                  onChange={(e) => setOfflineInput(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Nhập hoặc nói câu tiếng Anh của bạn (vd: I really like my job in accounting.)'
                      : 'Nhập hoặc nói câu tiếng Trung (vd: 我在会计公司工作，请把发票发给我。)'
                  }
                />
              </div>

              <div className="row-wrap">
                <button
                  type="button"
                  className={`btn btn-sm ${isListeningMic ? 'btn-danger' : 'btn-secondary'}`}
                  onClick={handleToggleMic}
                >
                  {isListeningMic ? <MicOff size={15} /> : <Mic size={15} />}
                  <span>{isListeningMic ? 'Dừng thu âm' : 'Nói bằng Micro'}</span>
                </button>
                <button type="button" className="btn btn-sm btn-accent" onClick={handleCheckOffline}>
                  <CheckCircle2 size={15} />
                  <span>Kiểm tra câu trả lời</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={handleCompleteOfflineSession}
                >
                  <span>Hoàn thành & Lưu buổi luyện ({offlineTurns} lượt)</span>
                </button>
              </div>

              {offlineResult && (
                <div className="stack-sm">
                  {offlineResult.issues.length === 0 ? (
                    <div className="banner banner-success">
                      <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                      <div className="banner-body">
                        Câu trả lời rõ ràng và không vi phạm các lỗi phổ biến!
                        {offlineResult.styleHints.length > 0 && (
                          <div style={{ marginTop: 4, fontSize: 12.5 }}>
                            Gợi ý trình bày: {offlineResult.styleHints.join(' ')}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    offlineResult.issues.map((issue, idx) => (
                      <div key={idx} className="banner banner-warning">
                        <AlertCircle size={18} style={{ flexShrink: 0 }} />
                        <div className="banner-body">
                          <div className="row-wrap" style={{ marginBottom: 4 }}>
                            <span className="badge badge-warning">
                              {labelErrorCategory(issue.category)}
                            </span>
                          </div>
                          <div>
                            <strong>Câu gốc:</strong> {issue.original}
                          </div>
                          <div>
                            <strong>Nên sửa thành:</strong>{' '}
                            <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                              {issue.corrected}
                            </span>
                          </div>
                          <div style={{ marginTop: 3 }}>{issue.explanation_vi}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'proxy' && (
        <div className="card stack-md">
          <div className="row-between">
            <h2 className="card-title">Phương thức B: Kết nối API trực tiếp (Cloudflare Worker)</h2>
            <span className={`badge ${settings.ai_proxy_enabled ? 'badge-success' : 'badge-neutral'}`}>
              {settings.ai_proxy_enabled ? 'Đang BẬT' : 'Đang TẮT (0 đồng)'}
            </span>
          </div>

          <div className="banner banner-warning">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <div className="banner-body">
              App <strong>không bao giờ</strong> lưu API key ở trình duyệt hay tự phát sinh chi phí. Để dùng chế độ này, hãy đặt secret{' '}
              <code>OPENAI_API_KEY</code> trên Cloudflare Worker và bật công tắc trong Cài đặt.
            </div>
          </div>

          {!settings.ai_proxy_enabled ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate('settings')}
            >
              <Settings size={16} />
              <span>Mở Cài đặt AI Proxy</span>
            </button>
          ) : (
            <div className="stack-sm">
              <textarea
                className="textarea"
                value={proxyMsg}
                onChange={(e) => setProxyMsg(e.target.value)}
                placeholder="Nhập câu trả lời để gửi cho AI Tutor qua Worker Proxy..."
              />
              <button
                type="button"
                className="btn btn-accent"
                disabled={proxyLoading}
                onClick={handleSendProxy}
              >
                <Send size={15} />
                <span>{proxyLoading ? 'Đang gửi...' : 'Gửi tin nhắn cho AI Tutor'}</span>
              </button>
              {proxyReply && (
                <div className="card-subtle stack-sm">
                  <div className="row-between">
                    <strong>Phản hồi từ AI Tutor</strong>
                    <AudioButton text={proxyReply} language={activeLanguage} voiceSettings={voiceSettings} />
                  </div>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{proxyReply}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="stack-md">
          {langReports.length === 0 ? (
            <div className="card empty-state">
              <Mic size={28} />
              <p>Chưa có báo cáo buổi luyện nói nào cho {isEn ? 'Tiếng Anh' : 'Tiếng Trung'}.</p>
              <button type="button" className="btn btn-sm btn-soft" onClick={() => setTab('chatgpt')}>
                Bắt đầu luyện nói ngay
              </button>
            </div>
          ) : (
            langReports.map((rep) => (
              <div key={rep.id} className="card stack-sm">
                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <div className="row-wrap">
                    <span className={`badge ${isEn ? 'badge-en' : 'badge-zh'}`}>
                      {labelSpeakingMode(rep.mode)}
                    </span>
                    <span className="card-meta">
                      {new Date(rep.created_at).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-soft"
                    aria-label="Xóa báo cáo"
                    onClick={() => handleDeleteReport(rep.id)}
                  >
                    <Trash2 size={14} />
                    <span>Xóa</span>
                  </button>
                </div>

                <div className="card-title">{rep.scenario_title}</div>

                <div className="grid-3">
                  <div className="card-subtle">
                    <div style={{ fontWeight: 800 }}>{rep.duration_minutes} phút</div>
                    <div className="card-meta">Thời lượng</div>
                  </div>
                  <div className="card-subtle">
                    <div style={{ fontWeight: 800 }}>{rep.turns_count} lượt</div>
                    <div className="card-meta">Tương tác</div>
                  </div>
                  <div className="card-subtle">
                    <div style={{ fontWeight: 800 }}>{rep.mistakes.length} lỗi</div>
                    <div className="card-meta">Đã ghi nhận</div>
                  </div>
                </div>

                {rep.mistakes.length > 0 && (
                  <div className="stack-sm">
                    {rep.mistakes.map((m, idx) => (
                      <div key={idx} className="card-subtle" style={{ fontSize: 13.5 }}>
                        <div>
                          <span style={{ color: 'var(--danger)' }}>✗ {m.original}</span> →{' '}
                          <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                            ✓ {m.corrected}
                          </span>
                        </div>
                        <div className="card-meta" style={{ marginTop: 2 }}>
                          {m.explanation_vi}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {rep.new_vocabulary.length > 0 && (
                  <div className="row-wrap">
                    <span className="card-meta">Từ mới:</span>
                    {rep.new_vocabulary.map((v) => (
                      <span key={v} className="badge badge-neutral">
                        {v}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
