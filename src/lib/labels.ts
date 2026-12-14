export const SKILL_LABELS_VI: Record<string, string> = {
  vocabulary: 'Từ vựng (Vocabulary)',
  grammar: 'Ngữ pháp (Grammar)',
  listening: 'Luyện Nghe (Listening)',
  speaking: 'Luyện Nói (Speaking)',
  writing: 'Luyện Viết (Writing)',
  reading: 'Đọc hiểu (Reading)',
  pronunciation: 'Phát âm & Thanh điệu',
  general: 'Học tổng hợp',
};

export const SKILL_LABELS_ZH_VI: Record<string, string> = {
  vocabulary: 'Từ vựng (词汇)',
  grammar: 'Ngữ pháp (语法)',
  listening: 'Luyện Nghe (听力)',
  speaking: 'Luyện Nói (口语)',
  writing: 'Viết & Chữ Hán (写作)',
  reading: 'Đọc hiểu (阅读)',
  pronunciation: 'Pinyin & Thanh điệu (语音)',
  general: 'Học tổng hợp',
};

export const EXERCISE_SUBTYPE_VI: Record<string, string> = {
  dictation: 'Nghe chép chính tả',
  fill_blank: 'Điền từ còn thiếu',
  dialogue: 'Nghe hội thoại',
  passage: 'Nghe đoạn văn',
  sentence: 'Nghe câu ngắn',
  reorder: 'Sắp xếp câu',
  vi_to_target: 'Dịch Việt → Ngoại ngữ',
  target_to_vi: 'Dịch sang tiếng Việt',
  email: 'Viết Email công việc',
  message: 'Viết tin nhắn ngắn',
  report: 'Viết báo cáo ngắn',
  paragraph: 'Viết đoạn văn',
  shadowing: 'Shadowing (Nhại giọng)',
  short_dialogue: 'Hội thoại ngắn',
  rapid_response: 'Phản xạ nhanh',
};

export const SPEAKING_MODE_VI: Record<string, string> = {
  free_conversation: 'Hội thoại tự do (Free Talk)',
  role_play: 'Nhập vai tình huống (Role Play)',
  rapid_response: 'Phản xạ nhanh (Rapid Response)',
  shadowing: 'Nhại giọng theo mẫu (Shadowing)',
  debate: 'Thảo luận & Tranh luận (Debate)',
  offline_practice: 'Luyện nói Offline',
};

export const ERROR_CATEGORY_VI: Record<string, string> = {
  Grammar: 'Ngữ pháp',
  Vocabulary: 'Từ vựng',
  'Sentence Structure': 'Cấu trúc câu',
  Pronunciation: 'Phát âm',
  Spelling: 'Chính tả',
  Speaking: 'Diễn đạt nói',
};

export function labelSkill(skill: string, language: 'en' | 'zh' = 'en'): string {
  if (language === 'zh' && SKILL_LABELS_ZH_VI[skill]) return SKILL_LABELS_ZH_VI[skill];
  return SKILL_LABELS_VI[skill] ?? skill;
}

export function labelSubtype(subtype: string): string {
  return EXERCISE_SUBTYPE_VI[subtype] ?? subtype;
}

export function labelSpeakingMode(mode: string): string {
  return SPEAKING_MODE_VI[mode] ?? mode;
}

export function labelErrorCategory(cat: string): string {
  return ERROR_CATEGORY_VI[cat] ?? cat;
}
