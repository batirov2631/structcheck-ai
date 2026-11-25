/**
 * Поиск по нормам для ИИ-чата (RAG), правила 2–3 CLAUDE.md:
 *  - Gemini получает 3–5 найденных фрагментов и отвечает только по ним, со ссылкой «документ, п. X»;
 *  - ответа во фрагментах нет — так и говорит (NOT_FOUND_ANSWER);
 *  - номер пункта, которого нет во фрагментах, — ответ не показываем (unknownClauses).
 * Чистые функции — их проверяют тесты. Сеть — только в embedQuery (fetch передаётся параметром).
 */

import { errorDetail, type GeminiErrorDetail } from './gemini.ts';
import type { NormFragment } from './norms-index.ts';
import type { ChatTurn } from './prompt.ts';

export const NOT_FOUND_ANSWER = 'В найденных фрагментах норм ответа на этот вопрос нет.';

/** Сколько фрагментов передаём Gemini. */
export const TOP_K = 5;

/**
 * Порог близости вопроса и фрагмента (косинус векторов gemini-embedding-2). Ниже — фрагмент «не про то».
 * Подобран на живом тесте 2026-11-24: нужные фрагменты — 0,75–0,79, вопрос «не про нормы» — до 0,64.
 */
export const MIN_SCORE = 0.66;

/** «6.2.3» → «п. 6.2.3»; «НП 2.1» → «НП, п. 2.1»; «вводная часть» — как есть. */
export function clauseLabel(clause: string): string {
  const na = clause.startsWith('НП ');
  const c = na ? clause.slice(3) : clause;
  const label = /\d/.test(c) ? `п. ${c}` : c;
  return na ? `НП, ${label}` : label;
}

/** Подпись источника: «СП РК EN 1993-1-1:2005/2011, п. 6.2.3». */
export function sourceLabel(f: Pick<NormFragment, 'number' | 'clause'>): string {
  return `${f.number}, ${clauseLabel(f.clause)}`;
}

/**
 * История + фрагменты + вопрос → contents для Gemini. Фрагменты — в последнем сообщении, рядом с вопросом.
 * calcContext — прикреплённый расчёт («Задать вопрос по этому расчёту»): его числа ИИ берёт как есть.
 */
export function buildRagContents(
  history: readonly ChatTurn[],
  question: string,
  fragments: readonly NormFragment[],
  calcContext?: string,
) {
  const block = fragments
    .map((f, i) => `[Фрагмент ${i + 1} — ${sourceLabel(f)}${f.edition ? ` (${f.edition})` : ''}]\n${f.text}`)
    .join('\n\n');
  const calc = calcContext
    ? `\n\nРасчёт пользователя (выполнен приложением по формулам норм; числа бери отсюда как есть, не пересчитывай; номера пунктов называй только из фрагментов):\n${calcContext}`
    : '';
  return [
    ...history.map((t) => ({ role: t.role === 'user' ? 'user' : 'model', parts: [{ text: t.text }] })),
    { role: 'user', parts: [{ text: `Найденные фрагменты норм:\n\n${block}${calc}\n\nВопрос: ${question}` }] },
  ];
}

function numbers(s: string): number[] {
  return s.split('.').map(Number);
}

function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
  return 0;
}

/** Пункт входит в диапазон фрагмента «3.1–3.5». */
function inRange(clause: string, fragments: readonly NormFragment[]): boolean {
  if (!/^\d+(\.\d+)*$/.test(clause)) return false;
  return fragments.some((f) => {
    const m = /^(?:НП )?(\d+(?:\.\d+)*)–(\d+(?:\.\d+)*)$/.exec(f.clause);
    return m ? cmp(numbers(clause), numbers(m[1])) >= 0 && cmp(numbers(clause), numbers(m[2])) <= 0 : false;
  });
}

/**
 * Номера пунктов из ответа («п. 6.2.3»), которых нет ни в подписях фрагментов, ни в их тексте.
 * Такой ответ ИИ «придумал» — его не показываем (правило 3).
 */
export function unknownClauses(answer: string, fragments: readonly NormFragment[]): string[] {
  const known = fragments.flatMap((f) => {
    const c = f.clause.replace(/^НП /, '');
    const range = /^([\dA-ZА-ЯЁ.]+)–([\dA-ZА-ЯЁ.]+)$/.exec(c);
    return range ? [c, range[1], range[2]] : [c];
  });
  const mentioned = [...answer.matchAll(/п\.\s*([A-ZА-ЯЁ]{0,2}\.?\d+(?:\.\d+)*)/g)].map((m) => m[1]);
  return [...new Set(mentioned)].filter(
    (c) =>
      !known.some((k) => k === c || c.startsWith(`${k}.`) || k.startsWith(`${c}.`)) &&
      !inRange(c, fragments) &&
      !fragments.some((f) => new RegExp(`(^|[^\\d.])${c.replace(/\./g, '\\.')}(?![\\d])`).test(f.text)),
  );
}

/** Номер пункта в тексте как отдельное число: «5.2» не находится внутри «5.2.2» или «15.2». */
function mentionsClause(text: string, clause: string): boolean {
  const esc = clause.replace(/\./g, '\\.');
  return new RegExp(`(^|[^\\d.])${esc}(?!\\d|\\.\\d)`).test(text);
}

/** Номер документа в тексте целиком: «СП РК EN 1993-1-1» не находится внутри «СП РК EN 1993-1-10». */
function mentionsDocument(text: string, number: string): boolean {
  const base = number.split(':')[0].trim();
  const at = text.indexOf(base);
  return at >= 0 && !/^[-\d]/.test(text.slice(at + base.length));
}

/** Фрагмент упомянут в тексте: документ + номер пункта (или граница диапазона «3.1–3.5»). */
function mentionsFragment(text: string, f: NormFragment): boolean {
  if (!mentionsDocument(text, f.number)) return false;
  const c = f.clause.replace(/^НП /, '');
  if (!/\d/.test(c)) return true; // «вводная часть» — достаточно документа
  const [from, to] = c.split('–');
  return mentionsClause(text, from) || (to !== undefined && mentionsClause(text, to));
}

/** Ссылки ответа в квадратных скобках: «[СП РК EN 1993-1-1:2005/2011, п. 6.2.6; …]» → по одной на элемент. */
export function bracketCitations(answer: string): string[] {
  return [...answer.matchAll(/\[([^\[\]]+)\]/g)]
    .flatMap((m) => m[1].split(';'))
    .map((c) => c.trim())
    .filter((c) => /п\.\s*\S/.test(c));
}

/**
 * Фрагменты, на которые ссылается ответ.
 * Есть ссылки в скобках (так велит инструкция) — берём только их: документ и пункт в одной скобке.
 * Так «см. также СП РК EN 1993-1-8» в тексте не превращается в источник.
 * Скобок нет — ищем документ и номер пункта по всему ответу.
 */
export function citedFragments(answer: string, fragments: readonly NormFragment[]): NormFragment[] {
  const brackets = bracketCitations(answer);
  if (brackets.length > 0) return fragments.filter((f) => brackets.some((b) => mentionsFragment(b, f)));
  return fragments.filter((f) => mentionsFragment(answer, f));
}

/**
 * Насколько фрагмент может быть хуже лучшего, чтобы его ещё передать Gemini.
 * Живой тест 2026-11-24: нужные фрагменты — 0,75–0,79; «соседние» по теме из другого документа — заметно ниже.
 */
export const RELATIVE_GAP = 0.06;

/** Отсекаем фрагменты, которые намного дальше от вопроса, чем лучший (hits — по убыванию близости). */
export function relevantHits<T extends { score: number }>(hits: readonly T[], gap = RELATIVE_GAP): T[] {
  if (hits.length === 0) return [];
  return hits.filter((h) => h.score >= hits[0].score - gap);
}

/**
 * Один источник на «документ + пункт»: пункт, разрезанный на несколько фрагментов, показываем одной плашкой,
 * тексты склеены по порядку страниц.
 */
export function mergeByClause(fragments: readonly NormFragment[]): NormFragment[] {
  const groups = new Map<string, NormFragment[]>();
  for (const f of fragments) {
    const key = `${f.docId}|${f.part}|${f.clause}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups.values()].map((g) => {
    if (g.length === 1) return g[0];
    const sorted = [...g].sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
    const texts = [...new Set(sorted.map((f) => f.text))];
    return { ...sorted[0], text: texts.join('\n\n…\n\n') };
  });
}

/** Ответ «нет в фрагментах»? (сравниваем без учёта точки и регистра). */
export function isNotFound(answer: string): boolean {
  return answer.toLowerCase().includes(NOT_FOUND_ANSWER.toLowerCase().replace(/\.$/, ''));
}

// ---- эмбеддинг вопроса ----

export type EmbedResult =
  | { ok: true; vector: number[] }
  /** detail — что ответил Google (для лога и точного текста ошибки). */
  /** timeout — Google не ответил за 20 с (это не «нет связи»). */
  | { ok: false; status: number; detail?: GeminiErrorDetail; body?: string; timeout?: true };

/** Вектор вопроса (формат gemini-embedding-2 для поиска: «task: search result | query: …»), нормированный. */
export async function embedQuery(
  apiKey: string,
  model: string,
  dims: number,
  question: string,
  fetchFn: typeof fetch = fetch,
): Promise<EmbedResult> {
  try {
    const res = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ content: { parts: [{ text: `task: search result | query: ${question}` }] }, outputDimensionality: dims }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, status: res.status, detail: errorDetail(res.status, body), body: body.slice(0, 2000) };
    }
    const data = (await res.json()) as { embedding?: { values?: number[] } };
    const v = data.embedding?.values;
    if (!Array.isArray(v) || v.length !== dims) return { ok: false, status: 502 };
    const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    return { ok: true, vector: v.map((x) => x / n) };
  } catch (e) {
    // AbortSignal.timeout бросает TimeoutError (в старых Node — AbortError).
    const name = (e as Error)?.name;
    return name === 'TimeoutError' || name === 'AbortError' ? { ok: false, status: 0, timeout: true } : { ok: false, status: 0 };
  }
}

/** Кэш векторов вопросов: одинаковый вопрос не тратит дневной лимит Google второй раз. */
export function createEmbedCache(limit = 500) {
  const map = new Map<string, number[]>();
  const key = (q: string) => q.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  return {
    get: (q: string) => map.get(key(q)),
    set: (q: string, v: number[]) => {
      if (map.size >= limit) map.delete(map.keys().next().value as string);
      map.set(key(q), v);
    },
  };
}
