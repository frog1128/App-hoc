import { ArrowRight, BookOpen, CheckCircle2, Headphones, Mic, PenLine, ScrollText } from 'lucide-react';
import { useState } from 'react';
import pinyinData from '../data/pinyin.json';
import type { LearningLevel, RouteId, SkillKey, VoiceSettings } from '../types';
import { getActiveDB, nowIso } from '../lib/db';
import { labelSkill } from '../lib/labels';
import { AudioButton } from '../components/AudioButton';

const HSK_LEVELS = ['HSK1', 'HSK2', 'HSK3', 'HSK4', 'HSK5', 'HSK6'];

interface PinyinItem {
  symbol: string;
  audio_sample: string;
  pinyin_sample: string;
  tip_vi: string;
}

interface PinyinSection {
  id: string;
  category: string;
  title_vi: string;
  description_vi: string;
  items: PinyinItem[];
}

interface ChinesePageProps {
  levels: LearningLevel[];
  vocabCount: number;
  grammarCount: number;
  voiceSettings: VoiceSettings;
  onNavigate: (route: RouteId) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function ChinesePage({
  levels,
  vocabCount,
  grammarCount,
  voiceSettings,
  onNavigate,
  onRefresh,
  onToast,
}: ChinesePageProps) {
  const sections = pinyinData.pinyinSections as PinyinSection[];
  const roadmap = pinyinData.hskRoadmap as Array<{ level: string; focus?: boolean; desc: string }>;
  const [activeSecId, setActiveSecId] = useState(sections[0]?.id ?? '');
  const activeSec = sections.find((s) => s.id === activeSecId) ?? sections[0];
  const zhLevels = levels.filter((l) => l.language === 'zh');

  const updateLevel = async (skill: SkillKey, newLevel: string) => {
    const db = getActiveDB();
    await db.learning_levels.put({
      id: `zh-${skill}`,
      language: 'zh',
      skill,
      level: newLevel,
      updated_at: nowIso(),
    });
    await onRefresh();
    onToast(`Đã cập nhật ${labelSkill(skill, 'zh')} lên ${newLevel}.`);
  };

  const skills: Array<{ skill: SkillKey; route: RouteId; icon: JSX.Element; sub: string }> = [
    { skill: 'vocabulary', route: 'vocabulary', icon: <BookOpen size={18} />, sub: `${vocabCount} từ vựng HSK` },
    { skill: 'grammar', route: 'grammar', icon: <CheckCircle2 size={18} />, sub: `${grammarCount} bài ngữ pháp` },
    { skill: 'listening', route: 'listening', icon: <Headphones size={18} />, sub: 'Nghe câu & hội thoại' },
    { skill: 'speaking', route: 'speaking', icon: <Mic size={18} />, sub: 'AI Tutor + Pinyin' },
    { skill: 'writing', route: 'writing', icon: <PenLine size={18} />, sub: 'Viết chữ Hán ô chữ Mễ' },
    { skill: 'reading', route: 'reading', icon: <ScrollText size={18} />, sub: 'Đọc hiểu + bật/tắt Pinyin' },
  ];

  return (
    <div className="page-stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Chương trình Tiếng Trung (HSK 1–6)</h1>
          <p className="page-subtitle">Chữ Giản thể + Pinyin chuẩn thanh điệu, luyện nghe nói công việc</p>
        </div>
        <span className="badge badge-zh">Mục tiêu 10 phút/ngày</span>
      </div>

      <div className="grid-2">
        {skills.map((item) => (
          <button
            key={item.skill}
            type="button"
            className="menu-tile"
            onClick={() => onNavigate(item.route)}
          >
            <span style={{ color: 'var(--zh-accent)' }}>{item.icon}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="menu-tile-title">{labelSkill(item.skill, 'zh')}</div>
              <div className="menu-tile-sub">{item.sub}</div>
            </div>
            <ArrowRight size={15} color="var(--text-muted)" />
          </button>
        ))}
      </div>

      <div className="card stack-md">
        <div>
          <h2 className="card-title">Phòng Luyện Pinyin & 4 Thanh điệu</h2>
          <p className="card-meta">Nghe mẫu với giọng đọc biểu cảm có tách nhịp rõ thanh điệu</p>
        </div>
        <div className="chip-row">
          {sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className={`chip ${sec.id === activeSec?.id ? 'active' : ''}`}
              onClick={() => setActiveSecId(sec.id)}
            >
              {sec.title_vi.split('—')[0].trim()}
            </button>
          ))}
        </div>

        {activeSec && (
          <div className="stack-sm">
            <p className="card-meta">{activeSec.description_vi}</p>
            {activeSec.items.map((item, idx) => (
              <div key={idx} className="card-subtle stack-sm">
                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <span className="badge badge-zh" style={{ marginRight: 8 }}>
                      {item.symbol}
                    </span>
                    <strong className="zh-text" style={{ fontSize: 18 }}>
                      {item.audio_sample}
                    </strong>{' '}
                    <span className="card-meta">({item.pinyin_sample})</span>
                  </div>
                  <AudioButton
                    text={item.audio_sample}
                    language="zh"
                    slowOption
                    voiceSettings={voiceSettings}
                    onWarning={onToast}
                  />
                </div>
                <div className="card-meta">Mẹo phát âm: {item.tip_vi}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card stack-md">
        <div>
          <h2 className="card-title">Trình độ từng kỹ năng Tiếng Trung</h2>
          <p className="card-meta">Tất cả kỹ năng đã được Việt hóa rõ ràng để dễ điều chỉnh</p>
        </div>
        <div className="grid-2-responsive">
          {zhLevels.map((lvl) => (
            <div key={lvl.id} className="row-between card-subtle">
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>{labelSkill(lvl.skill, 'zh')}</span>
              <select
                className="select"
                aria-label={`Trình độ ${labelSkill(lvl.skill, 'zh')}`}
                value={lvl.level}
                onChange={(e) => updateLevel(lvl.skill, e.target.value)}
                style={{ width: 98, minHeight: 36, padding: '4px 8px' }}
              >
                {HSK_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      <div className="card stack-md">
        <h2 className="card-title">Lộ trình HSK 1 → HSK 6</h2>
        <div className="stack-sm">
          {roadmap.map((r) => (
            <div key={r.level} className="row-between card-subtle">
              <div style={{ flex: 1 }}>
                <div className="row-wrap">
                  <span className="badge badge-zh">{r.level}</span>
                  {r.focus && <span className="badge badge-success">Trọng tâm</span>}
                </div>
                <p style={{ fontSize: 13, marginTop: 4, color: 'var(--text-secondary)' }}>{r.desc}</p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-soft"
                onClick={() => onNavigate('vocabulary')}
              >
                Học {r.level}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
