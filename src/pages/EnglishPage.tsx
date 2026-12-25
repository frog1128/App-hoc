import { ArrowRight, BookOpen, CheckCircle2, Headphones, Mic, PenLine, ScrollText } from 'lucide-react';
import { useMemo } from 'react';
import type { LearningLevel, RouteId, SkillKey, VocabItem } from '../types';
import { getActiveDB, nowIso } from '../lib/db';
import { labelSkill } from '../lib/labels';

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const ROADMAP = [
  { level: 'A1', focus: true, desc: 'Nền tảng sơ cấp: chào hỏi, giao tiếp cơ bản, sinh hoạt hàng ngày, công việc văn phòng & email đơn giản.' },
  { level: 'A2', focus: true, desc: 'Sơ trung cấp: theo dõi hóa đơn, đối chiếu công nợ, du lịch, mua sắm, gọi điện & họp ngắn.' },
  { level: 'B1', focus: true, desc: 'Trung cấp: trình bày báo cáo tài chính, giải thích số liệu, thương lượng deadline & công việc chuyên môn.' },
  { level: 'B2', focus: false, desc: 'Trung cao cấp: thuyết trình chuyên sâu, xử lý khiếu nại, kiểm toán, kinh doanh & công nghệ.' },
  { level: 'C1', focus: false, desc: 'Cao cấp: ngôn ngữ học thuật, điều hành doanh nghiệp, phân tích chuyên sâu & báo chí quốc tế.' },
  { level: 'C2', focus: false, desc: 'Thành thạo bản xứ: từ vựng học thuật tinh hoa, sắc thái biểu đạt chính xác & chuyên ngành nâng cao.' },
];

interface EnglishPageProps {
  levels: LearningLevel[];
  enVocab: VocabItem[];
  grammarCount: number;
  onNavigate: (route: RouteId) => void;
  onStudyVocabLevel: (level: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function EnglishPage({
  levels,
  enVocab,
  grammarCount,
  onNavigate,
  onStudyVocabLevel,
  onRefresh,
  onToast,
}: EnglishPageProps) {
  const enLevels = levels.filter((l) => l.language === 'en');
  const vocabCount = enVocab.length;

  const countsByLevel = useMemo(() => {
    const counts: Record<string, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };
    for (const v of enVocab) {
      counts[v.level] = (counts[v.level] ?? 0) + 1;
    }
    return counts;
  }, [enVocab]);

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
    {
      skill: 'vocabulary',
      route: 'vocabulary',
      icon: <BookOpen size={18} />,
      sub: `${vocabCount.toLocaleString('vi-VN')} từ vựng A1–C2`,
    },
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
          <p className="page-subtitle">
            Kho {vocabCount.toLocaleString('vi-VN')} từ vựng đầy đủ A1–C2, giao tiếp công sở, kế toán & tài chính
          </p>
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
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <h2 className="card-title">Lộ trình từ vựng đầy đủ CEFR A1 → C2</h2>
          <span className="badge badge-en">{vocabCount.toLocaleString('vi-VN')} từ</span>
        </div>
        <div className="stack-sm">
          {ROADMAP.map((r) => (
            <div key={r.level} className="row-between card-subtle">
              <div style={{ flex: 1 }}>
                <div className="row-wrap">
                  <span className="badge badge-en">{r.level}</span>
                  <span className="badge badge-neutral">
                    {(countsByLevel[r.level] ?? 0).toLocaleString('vi-VN')} từ
                  </span>
                  {r.focus && <span className="badge badge-success">Trọng tâm</span>}
                </div>
                <p style={{ fontSize: 13, marginTop: 4, color: 'var(--text-secondary)' }}>{r.desc}</p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-soft"
                onClick={() => onStudyVocabLevel(r.level)}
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
