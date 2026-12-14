import type { CorrectionMode, ErrorLogEntry, LanguageCode } from '../types';
import { labelSpeakingMode } from './labels';

interface Rule {
  pattern: RegExp;
  category: string;
  fix: (match: string) => string;
  explanation_vi: string;
}

const EN_RULES: Rule[] = [
  {
    pattern: /\bvery\s+like\b/gi,
    category: 'Grammar',
    fix: () => 'really like',
    explanation_vi:
      'Trong tiếng Anh không dùng "very" trực tiếp trước động từ "like". Hãy dùng "really like" hoặc "like ... very much".',
  },
  {
    pattern: /\bdiscuss\s+about\b/gi,
    category: 'Grammar',
    fix: () => 'discuss',
    explanation_vi: '"discuss" là ngoại động từ, không đi kèm giới từ "about" (ví dụ: "discuss the report").',
  },
  {
    pattern: /\bexplain\s+me\b/gi,
    category: 'Grammar',
    fix: () => 'explain to me',
    explanation_vi: 'Cấu trúc đúng là "explain something to someone" (ví dụ: "Could you explain this to me?").',
  },
  {
    pattern: /\bplease\s+find\s+attach\b/gi,
    category: 'Grammar',
    fix: () => 'Please find attached',
    explanation_vi: 'Trong email công sở, cần dùng phân từ quá khứ "attached": "Please find the file attached."',
  },
  {
    pattern: /\bcatch\s+the\s+deadline\b/gi,
    category: 'Vocabulary',
    fix: () => 'meet the deadline',
    explanation_vi: 'Cụm từ tự nhiên trong kinh doanh là "meet the deadline" (hoàn thành đúng hạn), không dùng "catch".',
  },
  {
    pattern: /\bmake\s+an?\s+audit\b/gi,
    category: 'Vocabulary',
    fix: () => 'conduct an audit',
    explanation_vi: 'Động từ chuẩn đi với "audit" là "conduct an audit" hoặc "carry out an audit".',
  },
  {
    pattern: /\bwould\s+you\s+mind\s+to\s+([a-z]+)\b/gi,
    category: 'Grammar',
    fix: (m) => m.replace(/to\s+([a-z]+)/i, '$1ing'),
    explanation_vi: 'Sau "Would you mind" phải dùng V-ing (ví dụ: "Would you mind sending..."), không dùng "to V".',
  },
  {
    pattern: /\b(he|she|it)\s+don['’]t\b/gi,
    category: 'Grammar',
    fix: (m) => m.replace(/don['’]t/i, "doesn't"),
    explanation_vi: 'Chủ ngữ ngôi thứ 3 số ít (he/she/it) đi với trợ động từ phủ định "doesn’t".',
  },
  {
    pattern: /\bhave\s+(sent|paid|received|finished|transferred)\b[^.?!]*\b(yesterday|last\s+(week|month|year|friday|monday)|ago)\b/gi,
    category: 'Grammar',
    fix: (m) => m.replace(/\bhave\s+/i, ''),
    explanation_vi:
      'Khi có mốc thời gian quá khứ cụ thể (yesterday, last week, ... ago), phải dùng Quá khứ đơn, không dùng Hiện tại hoàn thành.',
  },
  {
    pattern: /\bclarify\s+about\b/gi,
    category: 'Grammar',
    fix: () => 'clarify',
    explanation_vi: '"clarify" là ngoại động từ trực tiếp, không cần "about" (ví dụ: "clarify the terms").',
  },
  {
    pattern: /\bfollow\s+up\s+(the|my|our|this|your)\b/gi,
    category: 'Grammar',
    fix: (m) => m.replace(/follow\s+up\s+/i, 'follow up on '),
    explanation_vi: 'Khi theo dõi một chủ đề/email/hóa đơn cụ thể, cần giới từ "on": "follow up on the invoice".',
  },
  {
    pattern: /\bi\s+am\s+agree\b/gi,
    category: 'Grammar',
    fix: () => 'I agree',
    explanation_vi: '"agree" là động từ thường, không dùng "am agree". Hãy nói "I agree".',
  },
  {
    pattern: /\binformations\b/gi,
    category: 'Grammar',
    fix: () => 'information',
    explanation_vi: '"information" là danh từ không đếm được, không thêm "s".',
  },
];

const ZH_RULES: Rule[] = [
  {
    pattern: /([我你他她它]们?)是很([\u4e00-\u9fff]{1,2})/g,
    category: 'Grammar',
    fix: (m) => m.replace('是很', '很'),
    explanation_vi:
      'Trong tiếng Trung, câu tính từ dùng "Chủ ngữ + 很 + Tính từ" (ví dụ: 我很忙), KHÔNG dùng "是" trước tính từ.',
  },
  {
    pattern: /不有/g,
    category: 'Grammar',
    fix: () => '没有',
    explanation_vi: 'Động từ 有 luôn phủ định bằng 没 (没有 - không có), không bao giờ dùng 不有.',
  },
  {
    pattern: /帮忙([我你他她])/g,
    category: 'Sentence Structure',
    fix: (m) => m.replace('帮忙', '帮'),
    explanation_vi: '帮忙 là động từ ly hợp, không đặt tân ngữ phía sau. Hãy nói "帮我" hoặc "帮我的忙".',
  },
  {
    pattern: /工作(在[\u4e00-\u9fff]+)/g,
    category: 'Sentence Structure',
    fix: (m) => m.replace(/工作(在[\u4e00-\u9fff]+)/, '$1工作'),
    explanation_vi: 'Trong tiếng Trung, cụm địa điểm "在 + nơi chốn" phải đứng TRƯỚC động từ 工作 (ví dụ: 在公司工作).',
  },
  {
    pattern: /做发票/g,
    category: 'Vocabulary',
    fix: () => '开发票',
    explanation_vi: 'Động từ chuẩn đi với hóa đơn (发票) là 开 (kāi): 开发票 (xuất hóa đơn).',
  },
  {
    pattern: /二个/g,
    category: 'Grammar',
    fix: () => '两个',
    explanation_vi: 'Trước lượng từ 个 (và đa số lượng từ khác), dùng 两 (liǎng) thay vì 二: 两个.',
  },
  {
    pattern: /很喜欢非常|非常很/g,
    category: 'Grammar',
    fix: () => '非常喜欢',
    explanation_vi: 'Không ghép cùng lúc hai phó từ mức độ 很 và 非常. Hãy dùng một trong hai.',
  },
];

export interface CheckIssue {
  original: string;
  corrected: string;
  category: string;
  explanation_vi: string;
  syncable: boolean;
}

export interface OfflineCheckResult {
  issues: CheckIssue[];
  styleHints: string[];
  correctedFullText: string;
  matchedKeyPhrases: string[];
  missingKeyPhrases: string[];
}

/**
 * Checks a learner's sentence/paragraph offline.
 * Grammar & vocabulary rules are applied FIRST to produce an accurate corrected sentence;
 * punctuation/capitalization hints are kept separate so they NEVER overwrite a real grammar fix.
 */
export function checkTextOffline(
  text: string,
  language: LanguageCode,
  keyPhrases: string[] = []
): OfflineCheckResult {
  const trimmed = text.trim();
  const rules = language === 'en' ? EN_RULES : ZH_RULES;
  const sentences = trimmed
    .split(/(?<=[.?!。！？])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const list = sentences.length > 0 ? sentences : [trimmed];

  const issues: CheckIssue[] = [];
  const correctedSentences: string[] = [];

  for (const rawSent of list) {
    let working = rawSent;
    const matchedRules: Rule[] = [];

    for (const rule of rules) {
      if (rule.pattern.test(working)) {
        rule.pattern.lastIndex = 0;
        working = working.replace(rule.pattern, (m) => rule.fix(m));
        matchedRules.push(rule);
      }
      rule.pattern.lastIndex = 0;
    }

    // Polish capitalization & ending punctuation on the final corrected version
    let polished = working;
    if (language === 'en' && polished.length > 0) {
      if (/^[a-z]/.test(polished)) {
        polished = polished[0].toUpperCase() + polished.slice(1);
      }
      if (!/[.?!]$/.test(polished)) {
        polished = `${polished}.`;
      }
    }

    correctedSentences.push(polished);

    for (const rule of matchedRules) {
      issues.push({
        original: rawSent,
        corrected: polished,
        category: rule.category,
        explanation_vi: rule.explanation_vi,
        syncable: true,
      });
    }
  }

  const styleHints: string[] = [];
  if (language === 'en' && trimmed.length > 0) {
    if (/^[a-z]/.test(trimmed)) {
      styleHints.push('Chữ cái đầu câu tiếng Anh nên viết hoa.');
    }
    if (!/[.?!]$/.test(trimmed)) {
      styleHints.push('Nên kết thúc câu bằng dấu chấm (.), chấm hỏi (?) hoặc chấm than (!).');
    }
  }

  const lower = trimmed.toLowerCase();
  return {
    issues,
    styleHints,
    correctedFullText: correctedSentences.join(' '),
    matchedKeyPhrases: keyPhrases.filter((k) => lower.includes(k.toLowerCase())),
    missingKeyPhrases: keyPhrases.filter((k) => !lower.includes(k.toLowerCase())),
  };
}

export interface ParsedMistake {
  original: string;
  corrected: string;
  explanation_vi: string;
}

export function parseAiSessionReport(rawText: string): {
  mistakes: ParsedMistake[];
  vocab: string[];
  summary_vi: string;
} {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim());
  const mistakes: ParsedMistake[] = [];
  let cur: Partial<ParsedMistake> = {};
  const vocab: string[] = [];
  const summaryLines: string[] = [];

  const flush = () => {
    if (cur.original && cur.corrected) {
      mistakes.push({
        original: cur.original,
        corrected: cur.corrected,
        explanation_vi: cur.explanation_vi || 'Lỗi được AI Tutor ghi nhận trong buổi luyện nói.',
      });
    }
    cur = {};
  };

  for (const line of lines) {
    if (!line) continue;
    const origMatch = line.match(/^(?:[-*•\d.)\s]*)(?:câu gốc|original|sai)\s*[:：-]\s*(.+)$/i);
    if (origMatch) {
      if (cur.original && cur.corrected) flush();
      cur.original = origMatch[1].trim().replace(/^["“]|["”]$/g, '');
      continue;
    }
    const corrMatch = line.match(/^(?:[-*•\d.)\s]*)(?:câu đúng|câu sửa|corrected|đúng|sửa thành)\s*[:：-]\s*(.+)$/i);
    if (corrMatch) {
      cur.corrected = corrMatch[1].trim().replace(/^["“]|["”]$/g, '');
      continue;
    }
    const expMatch = line.match(/^(?:[-*•\d.)\s]*)(?:giải thích|explanation|lý do)\s*[:：-]\s*(.+)$/i);
    if (expMatch) {
      cur.explanation_vi = expMatch[1].trim();
      flush();
      continue;
    }
    const vocabMatch = line.match(/^(?:[-*•\d.)\s]*)(?:từ mới|từ vựng mới|vocabulary)\s*[:：-]\s*(.+)$/i);
    if (vocabMatch) {
      const items = vocabMatch[1]
        .split(/[,;、]/)
        .map((v) => v.trim())
        .filter(Boolean);
      vocab.push(...items);
      continue;
    }
    // Inline arrow format: "Sai: X -> Đúng: Y" or "X -> Y"
    const arrowMatch = line.match(/^(?:[-*•\d.)\s]*)(.+?)\s*(?:->|→)\s*(.+)$/);
    if (arrowMatch && !line.startsWith('http')) {
      flush();
      mistakes.push({
        original: arrowMatch[1].replace(/^(?:sai|câu gốc)\s*[:：]\s*/i, '').trim(),
        corrected: arrowMatch[2].replace(/^(?:đúng|câu đúng)\s*[:：]\s*/i, '').trim(),
        explanation_vi: 'Lỗi diễn đạt được AI Tutor sửa lại.',
      });
      continue;
    }
    if (line.length > 12) summaryLines.push(line);
  }
  flush();

  return {
    mistakes,
    vocab: Array.from(new Set(vocab)),
    summary_vi: summaryLines.slice(0, 3).join(' '),
  };
}

export function buildAiTutorPrompt(params: {
  language: LanguageCode;
  level: string;
  mode: string;
  correctionMode: CorrectionMode;
  scenarioTitle: string;
  rapidSeconds: number;
  topErrors: ErrorLogEntry[];
}): string {
  const isEn = params.language === 'en';
  const langLabel = isEn
    ? 'Tiếng Anh (English)'
    : 'Tiếng Trung phổ thông chữ giản thể (简体中文 + Pinyin có dấu thanh điệu)';

  const correctionGuide: Record<CorrectionMode, string> = {
    strict: 'Sửa NGAY MỌI lỗi (ngữ pháp, giới từ, phát âm/thanh điệu, dùng từ) sau mỗi lượt nói.',
    balanced: 'Trả lời tự nhiên trước, sau đó chỉ ra 1–2 lỗi quan trọng nhất và cách nói tự nhiên hơn.',
    fluency: 'Ưu tiên giữ mạch hội thoại trôi chảy, chỉ ghi chú lỗi nghiêm trọng và tổng kết lỗi ở cuối buổi.',
  };

  const errorBlock =
    params.topErrors.length > 0
      ? params.topErrors
          .slice(0, 5)
          .map(
            (e, i) =>
              `  ${i + 1}. Sai: "${e.original_sentence}" -> Đúng: "${e.corrected_sentence}" (${e.explanation_vi})`
          )
          .join('\n')
      : '  (Chưa có lỗi tồn đọng — hãy kiểm tra tự nhiên theo trình độ hiện tại.)';

  return `Bạn là gia sư ${langLabel} 1-1 chuyên dạy người Việt làm việc trong môi trường văn phòng / kế toán / tài chính.

1. THÔNG TIN BUỔI HỌC
- Ngôn ngữ luyện: ${langLabel}
- Trình độ hiện tại: ${params.level}
- Chế độ luyện: ${labelSpeakingMode(params.mode)}${params.mode === 'rapid_response' ? ` (Mỗi câu yêu cầu học viên phản xạ trong ${params.rapidSeconds} giây)` : ''}
- Tình huống / Chủ đề: ${params.scenarioTitle}
- Mức độ sửa lỗi: ${correctionGuide[params.correctionMode]}

2. GIỌNG ĐIỆU & NGẮT NGHỈ TỰ NHIÊN
- Hãy nói chuyện bằng giọng ấm áp, biểu cảm, có ngắt nghỉ tự nhiên như đồng nghiệp / giáo viên thật, KHÔNG đọc đều đều như máy.
- Mỗi lượt chỉ nói 1–3 câu ngắn gọn, rõ ràng rồi đặt câu hỏi gợi mở để tôi nói nhiều hơn.
${!isEn ? '- Với Tiếng Trung: luôn viết kèm Chữ Giản thể + Pinyin có dấu thanh điệu + nghĩa tiếng Việt ngắn khi sửa lỗi.' : ''}

3. CÁC LỖI TÔI HAY MẮC (HÃY CHỦ ĐỘNG GÀI TÌNH HUỐNG ĐỂ TÔI SỬA)
${errorBlock}

4. KHI TÔI NÓI "KẾT THÚC BUỔI HỌC"
Hãy xuất đúng mẫu báo cáo sau để tôi dán vào app My Language Tutor:
Câu gốc: <câu tôi nói sai>
Câu đúng: <câu chuẩn tự nhiên>
Giải thích: <giải thích ngắn gọn bằng tiếng Việt>
Từ vựng mới: <từ 1, từ 2, từ 3>

Bây giờ hãy chào tôi và bắt đầu ngay lượt hội thoại đầu tiên theo tình huống "${params.scenarioTitle}"!`;
}
