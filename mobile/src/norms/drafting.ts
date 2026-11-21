/**
 * Памятка «Оформление чертежей» из data/norms/drafting-guide.json и чек-лист.
 * Сам JSON здесь не меняется. Чистые функции — их проверяют тесты.
 */

import guideJson from '../data/norms/drafting-guide.json';

export interface DraftingTopic {
  id: string;
  title: string;
  standard?: string;
  table?: { columns: string[]; rows: string[][] };
  points?: string[];
  forms?: { form: string; useFor: string }[];
  fields?: { n: number | string; what: string }[];
  /** Пункты чек-листа. */
  check?: string[];
  sources?: string[];
}

export interface DraftingGuide {
  meta: {
    title: string;
    audience: string;
    compiled: string;
    disclaimer: string;
    basis: string;
  };
  topics: DraftingTopic[];
}

export const GUIDE = guideJson as DraftingGuide;

export function findTopic(guide: DraftingGuide, id: string): DraftingTopic | undefined {
  return guide.topics.find((t) => t.id === id);
}

// ---- чек-лист ----
// Храним тексты отмеченных пунктов. Если пункт в JSON поменяют, старая галочка просто пропадёт.

export function toggleChecked(checked: readonly string[], item: string): string[] {
  return checked.includes(item) ? checked.filter((c) => c !== item) : [...checked, item];
}

export function serializeChecked(checked: readonly string[]): string {
  return JSON.stringify({ version: 1, checked });
}

/** Читает сохранённые галочки и оставляет только пункты, которые есть в чек-листе. */
export function parseChecked(raw: string | null, items: readonly string[]): string[] {
  if (raw === null) return [];
  try {
    const data = JSON.parse(raw) as { version?: unknown; checked?: unknown };
    if (data?.version !== 1 || !Array.isArray(data.checked)) return [];
    return data.checked.filter((c): c is string => typeof c === 'string' && items.includes(c));
  } catch {
    return [];
  }
}
