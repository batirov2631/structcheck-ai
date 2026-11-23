/**
 * «Нормы для студентов»: подборки под задачу, уровень документа, словарь с подсветкой терминов,
 * разбор номера и «Недавно открытые». Данные — data/norms/collections.json и glossary.json (правит автор).
 * Чистые функции без React — их проверяют тесты.
 */

import collectionsJson from '../data/norms/collections.json';
import glossaryJson from '../data/norms/glossary.json';
import type { NormDocument, NormsCatalog } from './catalog';

// ---- данные ----

export interface CollectionItemData {
  number: string;
  why: string;
}

export interface CollectionData {
  id: string;
  title: string;
  icon: string;
  /** Показать ссылку на памятку «Оформление чертежей». */
  draftingGuide?: boolean;
  docs: CollectionItemData[];
}

export interface CollectionsFile {
  meta: { about: string; approved: string; levelRule: string };
  collections: CollectionData[];
  /** Номера, которые тоже «Базовые», хотя не входят в подборки. */
  basic: string[];
}

export interface GlossaryTerm {
  id: string;
  term: string;
  /** Основы слов для подсветки: «нагрузк», «расчетн сопротивлени» (многословные — через пробел). */
  match: string[];
  definition: string;
}

export interface NumberGuideExample {
  example: string;
  parts: { part: string; meaning: string }[];
  note: string;
}

export interface GlossaryFile {
  meta: { about: string; approved: string };
  terms: GlossaryTerm[];
  numberGuide: NumberGuideExample[];
}

export const COLLECTIONS = collectionsJson as CollectionsFile;
export const GLOSSARY = glossaryJson as GlossaryFile;

// ---- подборки ----

export interface CollectionItem {
  doc: NormDocument;
  why: string;
}

/** Документы подборки из каталога; номера, которых в каталоге нет, — в missing (тест следит, чтобы их не было). */
export function resolveCollection(
  catalog: NormsCatalog,
  collection: CollectionData,
): { items: CollectionItem[]; missing: string[] } {
  const items: CollectionItem[] = [];
  const missing: string[] = [];
  for (const { number, why } of collection.docs) {
    const doc = catalog.documents.find((d) => d.number === number);
    if (doc) items.push({ doc, why });
    else missing.push(number);
  }
  return { items, missing };
}

export function findCollection(data: CollectionsFile, id: string): CollectionData | undefined {
  return data.collections.find((c) => c.id === id);
}

// ---- уровень ----

export type DocLevel = 'basic' | 'special';

export const LEVEL_LABELS: Record<DocLevel, string> = { basic: 'Базовый', special: 'Специальный' };

/** Номера «базовых» документов: все из подборок + список basic. */
export function basicNumbers(data: CollectionsFile): Set<string> {
  return new Set([...data.collections.flatMap((c) => c.docs.map((d) => d.number)), ...data.basic]);
}

const BASIC = basicNumbers(COLLECTIONS);

export function levelOf(doc: Pick<NormDocument, 'number'>, basic: Set<string> = BASIC): DocLevel {
  return basic.has(doc.number) ? 'basic' : 'special';
}

// ---- подсветка терминов ----

export type TextPart = { text: string; termId?: string };

/** Для сравнения: нижний регистр, ё → е. */
function norm(s: string): string {
  return s.toLowerCase().replace(/ё/g, 'е');
}

const WORD = /[A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі0-9]+/g;

/**
 * Разбить текст на части; найденные термины словаря помечены termId.
 * Каждый термин подсвечивается только в первом месте, где встретился. Ищем самое длинное совпадение.
 */
export function highlightTerms(text: string, terms: readonly GlossaryTerm[] = GLOSSARY.terms): TextPart[] {
  const words = [...text.matchAll(WORD)].map((m) => ({ start: m.index!, end: m.index! + m[0].length, w: norm(m[0]) }));
  const patterns = terms.flatMap((t) => t.match.map((m) => ({ id: t.id, stems: norm(m).split(' ') })));
  patterns.sort((a, b) => b.stems.length - a.stems.length);

  const used = new Set<string>();
  const hits: { start: number; end: number; id: string }[] = [];
  for (let i = 0; i < words.length; ) {
    let matched: { id: string; len: number } | null = null;
    for (const p of patterns) {
      if (used.has(p.id) || i + p.stems.length > words.length) continue;
      // Короткие основы (2–3 буквы: «нп», «сп») — только целым словом, иначе — начало слова.
      const ok = p.stems.every((s, k) => (s.length <= 3 ? words[i + k].w === s : words[i + k].w.startsWith(s)));
      if (ok) {
        matched = { id: p.id, len: p.stems.length };
        break;
      }
    }
    if (matched) {
      used.add(matched.id);
      hits.push({ start: words[i].start, end: words[i + matched.len - 1].end, id: matched.id });
      i += matched.len;
    } else {
      i++;
    }
  }

  const parts: TextPart[] = [];
  let pos = 0;
  for (const h of hits) {
    if (h.start > pos) parts.push({ text: text.slice(pos, h.start) });
    parts.push({ text: text.slice(h.start, h.end), termId: h.id });
    pos = h.end;
  }
  if (pos < text.length) parts.push({ text: text.slice(pos) });
  return parts;
}

export function findTerm(id: string, terms: readonly GlossaryTerm[] = GLOSSARY.terms): GlossaryTerm | undefined {
  return terms.find((t) => t.id === id);
}

// ---- недавно открытые ----

export const RECENT_MAX = 10;

/** Открыли документ — он первый в списке, без повторов, не больше 10. */
export function pushRecent(list: readonly string[], id: string): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, RECENT_MAX);
}

export function serializeRecent(list: readonly string[]): string {
  return JSON.stringify({ version: 1, ids: list });
}

/** Испорченные данные → пусто; документов, которых больше нет в каталоге, — убираем. */
export function parseRecent(raw: string | null, knownIds: ReadonlySet<string>): string[] {
  if (raw === null) return [];
  try {
    const data = JSON.parse(raw) as { version?: unknown; ids?: unknown };
    if (data?.version !== 1 || !Array.isArray(data.ids)) return [];
    const ids = data.ids.filter((x): x is string => typeof x === 'string' && knownIds.has(x));
    return [...new Set(ids)].slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}
