import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Globe,
  Headphones,
  Home,
  LayoutGrid,
  Mic,
  Pause,
  PenLine,
  Play,
  Save,
  ScrollText,
  Settings,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppSettings,
  DailyLearningPlan,
  ErrorLogEntry,
  GrammarLesson,
  LanguageCode,
  LanguageProgressSummary,
  LearningLevel,
  LearningSession,
  RouteId,
  SkillKey,
  SpeakingSessionRecord,
  UserAccount,
  VocabItem,
  VocabReview,
  WritingSubmission,
} from './types';
import {
  DEFAULT_SETTINGS,
  computeLanguageProgress,
  ensureSeeded,
  getActiveDB,
  getMergedVocabulary,
  getOrCreateDailyPlan,
  logStudySession,
  toDateKey,
} from './lib/db';
import { getActiveUser, setActiveUserId } from './lib/users';
import { stopSpeaking } from './lib/speech';
import { Modal } from './components/Modal';
import { DashboardPage } from './pages/DashboardPage';
import { EnglishPage } from './pages/EnglishPage';
import { ChinesePage } from './pages/ChinesePage';
import { VocabularyPage } from './pages/VocabularyPage';
import { GrammarPage } from './pages/GrammarPage';
import { ListeningPage } from './pages/ListeningPage';
import { SpeakingPage } from './pages/SpeakingPage';
import { WritingPage } from './pages/WritingPage';
import { ReadingPage } from './pages/ReadingPage';
import { WeaknessPage } from './pages/WeaknessPage';
import { ProgressPage } from './pages/ProgressPage';
import { TeamPage } from './pages/TeamPage';
import { SettingsPage } from './pages/SettingsPage';

const VALID_ROUTES: RouteId[] = [
  'dashboard',
  'english',
  'chinese',
  'vocabulary',
  'grammar',
  'listening',
  'speaking',
  'writing',
  'reading',
  'weakness',
  'progress',
  'team',
  'settings',
];

function parseHashRoute(): RouteId {
  const clean = window.location.hash.replace(/^#\/?/, '').split('?')[0] as RouteId;
  return VALID_ROUTES.includes(clean) ? clean : 'dashboard';
}

function routeToSkill(route: RouteId): SkillKey | 'general' {
  switch (route) {
    case 'vocabulary':
    case 'grammar':
    case 'listening':
    case 'speaking':
    case 'writing':
    case 'reading':
      return route;
    default:
      return 'general';
  }
}

const EMPTY_PROGRESS = (language: LanguageCode): LanguageProgressSummary => ({
  language,
  total_minutes: 0,
  today_minutes: 0,
  week_minutes: 0,
  sessions_count: 0,
  streak_days: 0,
  days_over_20_min: 0,
  days_over_10_min: 0,
  vocab_learned: 0,
  vocab_mastered: 0,
  grammar_mastered: 0,
  errors_open: 0,
  errors_resolved: 0,
  by_skill: {},
});

export function App() {
  const [ready, setReady] = useState(false);
  const [route, setRoute] = useState<RouteId>(() => parseHashRoute());
  const [activeLanguage, setActiveLanguage] = useState<LanguageCode>('en');
  const [vocabInitialLevel, setVocabInitialLevel] = useState<string>('all');
  const [activeUser, setActiveUser] = useState<UserAccount>(() => getActiveUser());
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // DB state
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [dailyPlan, setDailyPlan] = useState<DailyLearningPlan | null>(null);
  const [levels, setLevels] = useState<LearningLevel[]>([]);
  const [vocabList, setVocabList] = useState<VocabItem[]>([]);
  const [reviews, setReviews] = useState<VocabReview[]>([]);
  const [grammarLessons, setGrammarLessons] = useState<GrammarLesson[]>([]);
  const [sessions, setSessions] = useState<LearningSession[]>([]);
  const [speakingHistory, setSpeakingHistory] = useState<SpeakingSessionRecord[]>([]);
  const [writingHistory, setWritingHistory] = useState<WritingSubmission[]>([]);
  const [errors, setErrors] = useState<ErrorLogEntry[]>([]);
  const [progressEn, setProgressEn] = useState<LanguageProgressSummary>(EMPTY_PROGRESS('en'));
  const [progressZh, setProgressZh] = useState<LanguageProgressSummary>(EMPTY_PROGRESS('zh'));

  // Auto-Start Study Timer state
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [manualPaused, setManualPaused] = useState(false);
  const [idlePaused, setIdlePaused] = useState(false);
  const lastActivityRef = useRef<number>(Date.now());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshData = useCallback(async () => {
    const db = getActiveDB();
    await ensureSeeded(db);
    const [
      st,
      plan,
      lvls,
      voc,
      revs,
      gram,
      sess,
      spk,
      wrt,
      errs,
      pEn,
      pZh,
    ] = await Promise.all([
      db.app_settings.get('singleton'),
      getOrCreateDailyPlan(toDateKey(), db),
      db.learning_levels.toArray(),
      getMergedVocabulary(db),
      db.vocabulary_review.toArray(),
      db.grammar_lessons.toArray(),
      db.learning_sessions.toArray(),
      db.speaking_history.toArray(),
      db.writing_history.toArray(),
      db.error_log.toArray(),
      computeLanguageProgress('en', db),
      computeLanguageProgress('zh', db),
    ]);

    setSettings(st ?? DEFAULT_SETTINGS);
    setDailyPlan(plan);
    setLevels(lvls);
    setVocabList(voc);
    setReviews(revs);
    setGrammarLessons(gram);
    setSessions(sess);
    setSpeakingHistory(spk);
    setWritingHistory(wrt);
    setErrors(errs);
    setProgressEn(pEn);
    setProgressZh(pZh);
    setReady(true);
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData, activeUser.id]);

  // Online / Offline listeners
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Hash routing sync (supports browser Back/Forward on PC & iPhone)
  useEffect(() => {
    const onHash = () => {
      const next = parseHashRoute();
      setRoute(next);
      if (next === 'chinese') setActiveLanguage('zh');
      if (next === 'english') setActiveLanguage('en');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: RouteId) => {
    stopSpeaking();
    setRoute(next);
    if (next === 'chinese') setActiveLanguage('zh');
    if (next === 'english') setActiveLanguage('en');
    setMenuOpen(false);
    if (window.location.hash !== `#/${next}`) {
      window.location.hash = `#/${next}`;
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const navigateToVocabLevel = useCallback(
    (level: string, lang: LanguageCode = 'en') => {
      setActiveLanguage(lang);
      setVocabInitialLevel(level);
      navigate('vocabulary');
    },
    [navigate]
  );

  const handleChangeLanguage = useCallback(
    (lang: LanguageCode) => {
      stopSpeaking();
      setActiveLanguage(lang);
      if (route === 'english' && lang === 'zh') navigate('chinese');
      else if (route === 'chinese' && lang === 'en') navigate('english');
    },
    [route, navigate]
  );

  const handleSwitchUser = useCallback(
    async (userId: string) => {
      setActiveUserId(userId);
      setActiveUser(getActiveUser());
      setTimerSeconds(0);
      await refreshData();
    },
    [refreshData]
  );

  // Auto-Start Study Timer with visibility + 2-minute idle pause + automatic 1-minute commit
  useEffect(() => {
    if (!settings.auto_timer_enabled) {
      setTimerRunning(false);
      return;
    }
    if (!manualPaused) {
      setTimerRunning(true);
    }
  }, [settings.auto_timer_enabled, manualPaused]);

  useEffect(() => {
    const markActive = () => {
      lastActivityRef.current = Date.now();
      if (idlePaused && settings.auto_timer_enabled && !manualPaused) {
        setIdlePaused(false);
        setTimerRunning(true);
      }
    };
    const onVis = () => {
      if (document.hidden) {
        setTimerRunning(false);
      } else if (settings.auto_timer_enabled && !manualPaused) {
        lastActivityRef.current = Date.now();
        setIdlePaused(false);
        setTimerRunning(true);
      }
    };
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [idlePaused, manualPaused, settings.auto_timer_enabled]);

  useEffect(() => {
    if (!timerRunning || !ready) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      // Pause automatically if idle > 120 seconds
      if (Date.now() - lastActivityRef.current > 120_000) {
        setIdlePaused(true);
        setTimerRunning(false);
        return;
      }
      setTimerSeconds((prev) => {
        const next = prev + 1;
        // Automatically commit every full 60 seconds earned (no sub-minute fake rounding!)
        if (next > 0 && next % 60 === 0) {
          logStudySession({
            language: activeLanguage,
            skill: routeToSkill(route),
            duration_minutes: 1,
            note: 'Tự động tính giờ học',
          }).then(() => refreshData());
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, ready, activeLanguage, route, refreshData]);

  const handleManualSaveTimer = async () => {
    const earned = Math.floor(timerSeconds / 60);
    if (earned < 1) {
      showToast('Cần học ít nhất 1 phút (60 giây) để ghi nhận phiên mới. Đồng hồ vẫn đang đếm tiếp!');
      return;
    }
    setTimerSeconds(0);
    showToast(`Đã chốt phiên học ${earned} phút!`);
  };

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const unresolvedErrorCount = errors.filter((e) => !e.resolved).length;
  const todayTotalMinutes = progressEn.today_minutes + progressZh.today_minutes;
  const targetMinutes =
    settings.daily_plan_config.en_minutes + settings.daily_plan_config.zh_minutes;

  const menuItems: Array<{ id: RouteId; title: string; sub: string; icon: JSX.Element }> = [
    { id: 'dashboard', title: 'Trang chủ', sub: 'Kế hoạch hôm nay', icon: <Home size={18} /> },
    { id: 'english', title: 'Tiếng Anh (CEFR)', sub: 'A1–C2 & 6 kỹ năng', icon: <Globe size={18} /> },
    { id: 'chinese', title: 'Tiếng Trung (HSK)', sub: 'Pinyin & HSK 1–6', icon: <Globe size={18} /> },
    { id: 'vocabulary', title: 'Từ vựng SRS', sub: 'Flashcard SM-2', icon: <BookOpen size={18} /> },
    { id: 'grammar', title: 'Ngữ pháp', sub: 'Lý thuyết & Test', icon: <CheckCircle2 size={18} /> },
    { id: 'listening', title: 'Luyện Nghe', sub: 'Dictation & Hội thoại', icon: <Headphones size={18} /> },
    { id: 'speaking', title: 'Luyện Nói AI Tutor', sub: 'Giọng biểu cảm & 0đ', icon: <Mic size={18} /> },
    { id: 'writing', title: 'Luyện Viết', sub: 'Sửa lỗi & Chữ Hán', icon: <PenLine size={18} /> },
    { id: 'reading', title: 'Đọc hiểu', sub: 'Bài đọc công sở', icon: <ScrollText size={18} /> },
    { id: 'weakness', title: 'Điểm yếu', sub: `${unresolvedErrorCount} lỗi cần sửa`, icon: <AlertTriangle size={18} /> },
    { id: 'progress', title: 'Tiến độ', sub: 'Thống kê & mốc 90d', icon: <BarChart3 size={18} /> },
    { id: 'team', title: 'Đội nhóm & Đồng bộ', sub: 'User & PC ↔ iPhone', icon: <Users size={18} /> },
    { id: 'settings', title: 'Cài đặt & Sao lưu', sub: 'Giọng đọc & JSON', icon: <Settings size={18} /> },
  ];

  const langNavRoute: RouteId = activeLanguage === 'en' ? 'english' : 'chinese';

  return (
    <div className="app-shell" data-lang={activeLanguage}>
      {isOffline && (
        <div className="offline-strip">
          Đang học chế độ Offline — Mọi tiến độ vẫn được lưu an toàn trên thiết bị.
        </div>
      )}

      <header className="app-header">
        <div className="app-header-inner">
          <button
            type="button"
            className="app-brand"
            onClick={() => navigate('dashboard')}
            style={{ textAlign: 'left' }}
          >
            <span className="app-brand-mark">LT</span>
            <div style={{ minWidth: 0 }}>
              <div className="app-brand-title">My Language Tutor</div>
              <span className="app-brand-sub">
                Hôm nay: {todayTotalMinutes}/{targetMinutes} phút
              </span>
            </div>
          </button>

          <div className="header-actions">
            <div className="lang-switch" role="group" aria-label="Chọn ngôn ngữ">
              <button
                type="button"
                className={`lang-switch-btn ${activeLanguage === 'en' ? 'active-en' : ''}`}
                onClick={() => handleChangeLanguage('en')}
              >
                Anh
              </button>
              <button
                type="button"
                className={`lang-switch-btn ${activeLanguage === 'zh' ? 'active-zh' : ''}`}
                onClick={() => handleChangeLanguage('zh')}
              >
                Trung
              </button>
            </div>

            <button
              type="button"
              className="user-pill-btn"
              title="Đổi User / Đối chiếu Team / Đồng bộ"
              onClick={() => navigate('team')}
            >
              <span className="user-avatar-dot" style={{ background: activeUser.color }}>
                {activeUser.name.slice(0, 1).toUpperCase()}
              </span>
              <span>{activeUser.name}</span>
            </button>

            <button
              type="button"
              className="icon-btn"
              aria-label="Mở menu tất cả mục học"
              onClick={() => setMenuOpen(true)}
            >
              <LayoutGrid size={18} />
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        {/* Live Auto-Start Study Timer Strip */}
        <div className="timer-strip" style={{ marginBottom: 14 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className={`live-dot ${timerRunning ? '' : 'paused'}`} />
            <span style={{ fontSize: 13, fontWeight: 700 }} className="mono">
              {formatTimer(timerSeconds)}
            </span>
            <span className="card-meta">
              {timerRunning
                ? 'Đang tự tính giờ (tự lưu mỗi phút)'
                : idlePaused
                ? 'Tạm dừng do nghỉ >2p'
                : 'Đang tạm dừng'}
            </span>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              style={{ minHeight: 32, padding: '0 10px' }}
              onClick={() => {
                if (timerRunning) {
                  setManualPaused(true);
                  setTimerRunning(false);
                } else {
                  setManualPaused(false);
                  setIdlePaused(false);
                  lastActivityRef.current = Date.now();
                  setTimerRunning(true);
                }
              }}
            >
              {timerRunning ? <Pause size={13} /> : <Play size={13} />}
              <span>{timerRunning ? 'Tạm dừng' : 'Tiếp tục'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              style={{ minHeight: 32, padding: '0 10px' }}
              onClick={handleManualSaveTimer}
            >
              <Save size={13} />
              <span>Chốt</span>
            </button>
          </div>
        </div>

        {!ready ? (
          <div className="card empty-state">Đang tải dữ liệu học tập...</div>
        ) : (
          <>
            {route === 'dashboard' && (
              <DashboardPage
                activeLanguage={activeLanguage}
                activeUser={activeUser}
                settings={settings}
                dailyPlan={dailyPlan}
                progressEn={progressEn}
                progressZh={progressZh}
                levels={levels}
                vocabTotal={vocabList.filter((v) => v.language === activeLanguage).length}
                reviews={reviews}
                errors={errors}
                grammarLessons={grammarLessons}
                onNavigate={navigate}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'english' && (
              <EnglishPage
                levels={levels}
                enVocab={vocabList.filter((v) => v.language === 'en')}
                grammarCount={grammarLessons.filter((g) => g.language === 'en').length}
                onNavigate={navigate}
                onStudyVocabLevel={(lvl) => navigateToVocabLevel(lvl, 'en')}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'chinese' && (
              <ChinesePage
                levels={levels}
                vocabCount={vocabList.filter((v) => v.language === 'zh').length}
                grammarCount={grammarLessons.filter((g) => g.language === 'zh').length}
                voiceSettings={settings.voice}
                onNavigate={navigate}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'vocabulary' && (
              <VocabularyPage
                activeLanguage={activeLanguage}
                initialLevel={vocabInitialLevel}
                vocabList={vocabList}
                reviews={reviews}
                voiceSettings={settings.voice}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'grammar' && (
              <GrammarPage
                activeLanguage={activeLanguage}
                lessons={grammarLessons}
                voiceSettings={settings.voice}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'listening' && (
              <ListeningPage
                activeLanguage={activeLanguage}
                voiceSettings={settings.voice}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'speaking' && (
              <SpeakingPage
                activeLanguage={activeLanguage}
                settings={settings}
                levels={levels}
                errors={errors}
                speakingHistory={speakingHistory}
                onNavigate={navigate}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'writing' && (
              <WritingPage
                activeLanguage={activeLanguage}
                history={writingHistory}
                voiceSettings={settings.voice}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'reading' && (
              <ReadingPage
                activeLanguage={activeLanguage}
                voiceSettings={settings.voice}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'weakness' && (
              <WeaknessPage
                activeLanguage={activeLanguage}
                errors={errors}
                voiceSettings={settings.voice}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'progress' && (
              <ProgressPage
                activeLanguage={activeLanguage}
                progressEn={progressEn}
                progressZh={progressZh}
                levels={levels}
                sessions={sessions}
              />
            )}
            {route === 'team' && (
              <TeamPage
                activeUser={activeUser}
                onSwitchUser={handleSwitchUser}
                onRefresh={refreshData}
                onToast={showToast}
              />
            )}
            {route === 'settings' && (
              <SettingsPage settings={settings} onRefresh={refreshData} onToast={showToast} />
            )}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Điều hướng chính">
        <div className="bottom-nav-inner">
          <button
            type="button"
            className={`bottom-nav-item ${route === 'dashboard' ? 'active' : ''}`}
            onClick={() => navigate('dashboard')}
          >
            <Home size={19} />
            <span>Trang chủ</span>
          </button>
          <button
            type="button"
            className={`bottom-nav-item ${
              route === 'english' || route === 'chinese' ? 'active' : ''
            }`}
            onClick={() => navigate(langNavRoute)}
          >
            <Globe size={19} />
            <span>{activeLanguage === 'en' ? 'Tiếng Anh' : 'Tiếng Trung'}</span>
          </button>
          <button
            type="button"
            className={`bottom-nav-item ${route === 'speaking' ? 'active' : ''}`}
            onClick={() => navigate('speaking')}
          >
            <Mic size={19} />
            <span>AI Tutor</span>
          </button>
          <button
            type="button"
            className={`bottom-nav-item ${route === 'weakness' ? 'active' : ''}`}
            onClick={() => navigate('weakness')}
          >
            <AlertTriangle size={19} />
            <span>Điểm yếu</span>
            {unresolvedErrorCount > 0 && (
              <span className="bottom-nav-badge">{unresolvedErrorCount}</span>
            )}
          </button>
          <button
            type="button"
            className={`bottom-nav-item ${route === 'team' ? 'active' : ''}`}
            onClick={() => navigate('team')}
          >
            <Users size={19} />
            <span>Team</span>
          </button>
        </div>
      </nav>

      <Modal
        open={menuOpen}
        title="Menu học tập (13 mục)"
        subtitle="Chọn kỹ năng, bảng đối chiếu Team hoặc cài đặt"
        onClose={() => setMenuOpen(false)}
      >
        <div className="menu-grid">
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`menu-tile ${route === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <span>{item.icon}</span>
              <div style={{ minWidth: 0 }}>
                <div className="menu-tile-title">{item.title}</div>
                <div className="menu-tile-sub">{item.sub}</div>
              </div>
            </button>
          ))}
        </div>
      </Modal>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
