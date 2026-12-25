import curriculum from './curriculum.json';
import a1Data from './en-vocab/a1.json';
import a2Data from './en-vocab/a2.json';
import b1Data from './en-vocab/b1.json';
import b2Data from './en-vocab/b2.json';
import c1Data from './en-vocab/c1.json';
import c2Data from './en-vocab/c2.json';
import type { LanguageCode, VocabItem } from '../types';

export const EN_CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type EnCefrLevel = (typeof EN_CEFR_LEVELS)[number];

type CompactVocabRow = [
  string, // 0: id
  string, // 1: term
  string, // 2: pronunciation
  string, // 3: meaning_vi
  string, // 4: word_type
  string, // 5: example_sentence
  string, // 6: example_translation_vi
  string, // 7: topic
  string[]?, // 8: synonyms
  string[]?, // 9: collocations
  string?, // 10: common_mistake_vi
];

interface LevelFilePayload {
  level: string;
  count: number;
  items: CompactVocabRow[];
}

const LEVEL_PACKS: LevelFilePayload[] = [
  a1Data as LevelFilePayload,
  a2Data as LevelFilePayload,
  b1Data as LevelFilePayload,
  b2Data as LevelFilePayload,
  c1Data as LevelFilePayload,
  c2Data as LevelFilePayload,
];

function makeKey(lang: LanguageCode, term: string): string {
  return `${lang}:${term.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

let cachedEnVocab: VocabItem[] | null = null;
let cachedZhVocab: VocabItem[] | null = null;
let cachedAllVocab: VocabItem[] | null = null;
let cachedBuiltInIds: Set<string> | null = null;

export const EN_VOCAB_COUNTS_BY_LEVEL: Record<EnCefrLevel, number> = {
  A1: a1Data.count,
  A2: a2Data.count,
  B1: b1Data.count,
  B2: b2Data.count,
  C1: c1Data.count,
  C2: c2Data.count,
};

export function getBuiltInEnVocab(): VocabItem[] {
  if (cachedEnVocab) return cachedEnVocab;
  const list: VocabItem[] = [];
  for (const pack of LEVEL_PACKS) {
    const level = pack.level;
    for (const row of pack.items) {
      const item: VocabItem = {
        id: row[0],
        dedupe_key: makeKey('en', row[1]),
        language: 'en',
        term: row[1],
        pronunciation: row[2],
        meaning_vi: row[3],
        word_type: row[4],
        example_sentence: row[5],
        example_translation_vi: row[6],
        topic: row[7],
        level,
        is_hard: false,
        is_custom: false,
      };
      if (row[8] && row[8].length > 0) item.synonyms = row[8];
      if (row[9] && row[9].length > 0) item.collocations = row[9];
      if (row[10]) item.common_mistake_vi = row[10];
      list.push(item);
    }
  }
  cachedEnVocab = list;
  return list;
}

export function getBuiltInZhVocab(): VocabItem[] {
  if (cachedZhVocab) return cachedZhVocab;
  cachedZhVocab = (curriculum.zhVocab as Array<VocabItem & { common_mistakes?: string }>).map((v) => ({
    ...v,
    dedupe_key: makeKey('zh', v.term),
    common_mistake_vi: v.common_mistake_vi ?? v.common_mistakes,
    is_hard: false,
    is_custom: false,
  }));
  return cachedZhVocab;
}

export function getBuiltInVocab(): VocabItem[] {
  if (cachedAllVocab) return cachedAllVocab;
  cachedAllVocab = [...getBuiltInEnVocab(), ...getBuiltInZhVocab()];
  return cachedAllVocab;
}

export function isBuiltInVocabId(id: string): boolean {
  if (!cachedBuiltInIds) {
    cachedBuiltInIds = new Set(getBuiltInVocab().map((v) => v.id));
  }
  return cachedBuiltInIds.has(id);
}
