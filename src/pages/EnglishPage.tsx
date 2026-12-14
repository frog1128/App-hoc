import { ArrowRight, BookOpen, CheckCircle2, Headphones, Mic, PenLine, ScrollText } from 'lucide-react';
import type { LearningLevel, RouteId, SkillKey } from '../types';
import { getActiveDB, nowIso } from '../lib/db';
import { labelSkill } from '../lib/labels';

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const ROADMAP = [
  { level: 'A1', focus: true, desc: 'Chào hỏi, giới thiệu công việc kế toán/văn phòng, thì hiện tại đơn, email cơ bản.' },
  { level: 'A2', focus: true, desc: 'Theo dõi hóa đơn, đối chiếu công nợ, quá khứ đơn, gọi điện & họp ngắn.' },
  { level: 'B1', focus: true, desc: 'Trình bày báo cáo tài chính, giải thích chênh lệch số liệu, thương lượng deadline.' },
  { level: 'B2', focus: false, desc: 'Thuyết trình chuyên sâu, xử lý khiếu nại khách hàng & kiểm toán.' },
];

interface EnglishPageProps {
  levels: LearningLevel[];
  vocabCount: number;
  grammarCount: number;
  onNavigate: (route: RouteId) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function EnglishPage({
  levels,
  vocabCount,
  grammarCount,
  onNavigate,
  onRefresh,
  onToast,
}: EnglishPageProps) {
  const enLevels = levels.filter((l) => l.language === 'en');

  const updateLevel = async (skill: SkillKey, newLevel: string) => {
    const db = getActiveDB();
    await db.learning_levels.put({
      id: `en-${skill}`,
      language: 'en',
      skill,
      level: newLevel,
      updated_at: nowIso(),
    });
    await onRefresh();
    onToast(`Đã cập nhật ${labelSkill(skill, 'en')} lên ${newLevel}.`);
  };

  const skills: Array<{ skill: SkillKey; route: RouteId; icon: JSX.Element; sub: string }> = [
    { skill: 'vocabulary', route: 'vocabulary', icon: <BookOpen size={18} />, sub: `${vocabCount} từ vựng SRS` },
    { skill: 'grammar', route: 'grammar', icon: <CheckCircle2 size={18} />, sub: `${grammarCount} bài ngữ pháp` },
    { skill: 'listening', route: 'listening', icon: <Headphones size={18} />, sub: 'Nghe chép & hội thoại' },
    { skill: 'speaking', route: 'speaking', icon: <Mic size={18} />, sub: 'AI Tutor & phản xạ' },
    { skill: 'writing', route: 'writing', icon: <PenLine size={18} />, sub: 'Email & đặt câu' },
    { skill: 'reading', route: 'reading', icon: <ScrollText size={18} />, sub: 'Đọc hiểu công sở' },
  ];

  return (
    <div className="page-stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-title">Chương trình Tiếng Anh (CEFR A1–C2)</h1>
          <p className="page-subtitle">Ưu tiên giao tiếp công sở, kế toán, tài chính và phản xạ thực tế</p>
        </div>
        <span className="badge badge-en">Ưu tiên 20 phút/ngày</span>
      </div>

      <div className="grid-2">
        {skills.map((item) => (
          <button
            key={item.skill}
            type="button"
            className="menu-tile"
            onClick={() => onNavigate(item.route)}
          >
            <span style={{ color: 'var(--brand-primary)' }}>{item.icon}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="menu-tile-title">{labelSkill(item.skill, 'en')}</div>
              <div className="menu-tile-sub">{item.sub}</div>
            </div>
            <ArrowRight size={15} color="var(--text-muted)" />
          </button>
        ))}
      </div>

      <div className="card stack-md">
        <div>
          <h2 className="card-title">Trình độ từng kỹ năng Tiếng Anh</h2>
          <p className="card-meta">AI Tutor sẽ tự động điều chỉnh độ khó theo trình độ bạn chọn ở đây</p>
        </div>
        <div className="grid-2-responsive">
          {enLevels.map((lvl) => (
            <div key={lvl.id} className="row-between card-subtle">
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>{labelSkill(lvl.skill, 'en')}</span>
              <select
                className="select"
                aria-label={`Trình độ ${labelSkill(lvl.skill, 'en')}`}
                value={lvl.level}
                onChange={(e) => updateLevel(lvl.skill, e.target.value)}
                style={{ width: 92, minHeight: 36, padding: '4px 8px' }}
              >
                {CEFR_LEVELS.map((lv) => (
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
        <h2 className="card-title">Lộ trình trọng tâm A1 → B1</h2>
        <div className="stack-sm">
          {ROADMAP.map((r) => (
            <div key={r.level} className="row-between card-subtle">
              <div style={{ flex: 1 }}>
                <div className="row-wrap">
                  <span className="badge badge-en">{r.level}</span>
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
