/**
 * ИИ по одному документу норм (правила 2–3 CLAUDE.md):
 *  - «Кратко о документе» — пересказ только по фрагментам документа;
 *  - «Спросить ИИ про этот документ» — ответ только по найденным фрагментам, со ссылкой на пункт;
 *    нет ответа во фрагментах — так и сказать. Номера пунктов — только из переданных фрагментов.
 * Чистые функции — их проверяют тесты. Сеть — только в embedQuery (fetch передаётся параметром).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type { NormFragment } from './norms-index.ts';

/** Версия инструкции пересказа — входит в ключ кэша: поменяли инструкцию — пересказы пересчитаются. */
export const SUMMARY_PROMPT_VERSION = 2;

/** Бесплатный тариф: 1000 эмбеддингов в день; обнуляется в полночь по Тихоокеанскому времени = 13:00 в Алматы. */
export const EMBED_LIMIT_MESSAGE =
  'Поиск по нормам на сегодня исчерпан (бесплатный лимит Google). Снова можно после 13:00 по Алматы. «Кратко о документе» работает.';

export const SUMMARY_NOTE ='Пересказ ИИ по тексту документа — сверяйтесь с оригиналом.';
export const ASK_NOTE = 'Ответ ИИ по фрагментам документа — сверяйтесь с оригиналом. Предварительно, не заменяет проверку инженером.';
export const NOT_FOUND_ANSWER = 'В найденных фрагментах этого документа ответа нет.';

const MAX_QUESTION = 500;
const MAX_HISTORY = 6;

export type AskTurn = { role: 'user' | 'assistant'; text: string };

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

function docIdOk(v: unknown): v is string {
  return typeof v === 'string' && /^[a-z0-9-]{3,80}$/.test(v);
}

export function parseSummaryRequest(body: unknown): Parsed<{ docId: string }> {
  const b = (body ?? {}) as Record<string, unknown>;
  return docIdOk(b.docId) ? { ok: true, value: { docId: b.docId } } : { ok: false, message: 'Не указан документ' };
}

export function parseAskRequest(body: unknown): Parsed<{ docId: string; question: string; history: AskTurn[] }> {
  const b = (body ?? {}) as Record<string, unknown>;
  if (!docIdOk(b.docId)) return { ok: false, message: 'Не указан документ' };
  const question = typeof b.question === 'string' ? b.question.trim() : '';
  if (question.length < 2) return { ok: false, message: 'Пустой вопрос' };
  if (question.length > MAX_QUESTION) return { ok: false, message: `Вопрос длиннее ${MAX_QUESTION} знаков — сократите` };
  const history: AskTurn[] = [];
  if (Array.isArray(b.history)) {
    for (const t of b.history.slice(-MAX_HISTORY)) {
      const x = t as Record<string, unknown>;
      if ((x?.role === 'user' || x?.role === 'assistant') && typeof x.text === 'string') {
        history.push({ role: x.role, text: x.text.slice(0, 2000) });
      }
    }
  }
  return { ok: true, value: { docId: b.docId, question, history } };
}

/** Подпись фрагмента: «п. 6.2.3», «НП п. 2.1 (изм. 2021)», «вводная часть». */
export function fragmentLabel(f: Pick<NormFragment, 'clause' | 'edition'>): string {
  const clause = /\d/.test(f.clause) ? f.clause.replace(/^(НП )?/, (m) => `${m}п. `) : f.clause;
  return f.edition ? `${clause} (${f.edition})` : clause;
}

function fragmentsBlock(fragments: readonly NormFragment[]): string {
  return fragments.map((f, i) => `[Фрагмент ${i + 1} — ${fragmentLabel(f)}]\n${f.text}`).join('\n\n');
}

const COMMON_RULES = [
  'Отвечай по-русски, простыми словами для студента строительного вуза.',
  'Используй ТОЛЬКО переданные фрагменты документа. Ничего не добавляй из памяти: ни требований, ни чисел, ни номеров пунктов, ни других документов, которых нет во фрагментах.',
  'Номер пункта называй только так, как он подписан у фрагмента («п. 6.2.3»).',
  'Формулы во фрагментах могли распознаться с ошибками (буквы и индексы слиплись). Не переписывай формулы и численные коэффициенты — называй пункт и номер формулы, например «формула (6.5) в п. 6.2.3», и советуй посмотреть её в оригинале.',
  'Не выполняй расчёты: расчёты делает приложение во вкладке «Расчёты».',
];

export function buildSummaryPrompt(number: string, title: string, intro: readonly NormFragment[], headings: readonly string[]) {
  const system = [
    `Ты кратко пересказываешь документ ${number} «${title}» для студента.`,
    ...COMMON_RULES,
    'Формат ответа (без вступления):',
    'О чём: 1–2 предложения.',
    'Когда нужен: 2–3 пункта списка (в каких задачах и курсовых пригодится) — только то, что следует из текста.',
    'Главные разделы: 4–8 пунктов списка — самые важные разделы из ВСЕГО списка заголовков ниже (по всему документу, а не только из начала; «Общие положения», «Нормативные ссылки» и «Термины» можно пропустить), по одному короткому пояснению.',
    'Если во фрагментах мало информации — так и напиши, не додумывай.',
  ].join('\n');
  const user = `Начало документа:\n\n${fragmentsBlock(intro)}\n\nЗаголовки разделов:\n${headings.join('\n')}`;
  return { system, contents: [{ role: 'user', parts: [{ text: user }] }] };
}

export function buildAskPrompt(number: string, title: string, question: string, fragments: readonly NormFragment[], history: readonly AskTurn[]) {
  const system = [
    `Ты отвечаешь на вопросы по одному документу: ${number} «${title}».`,
    ...COMMON_RULES,
    'Каждое утверждение подкрепляй ссылкой на пункт в квадратных скобках, например [п. 6.2.3].',
    `Если во фрагментах нет ответа на вопрос, ответь ровно: «${NOT_FOUND_ANSWER}» и одним предложением подскажи, в каком другом разделе или документе стоит поискать — без номеров пунктов.`,
    'Ответ — до 8 коротких предложений или пунктов.',
  ].join('\n');
  const contents = [
    ...history.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.text }] })),
    { role: 'user', parts: [{ text: `Фрагменты документа:\n\n${fragmentsBlock(fragments)}\n\nВопрос: ${question}` }] },
  ];
  return { system, contents };
}

/** Какие из переданных фрагментов упомянуты в ответе («п. 6.2.3» / «[п. 6.2.3]»). */
export function citedFragments(answer: string, fragments: readonly NormFragment[]): NormFragment[] {
  return fragments.filter((f) => /\d/.test(f.clause) && answer.includes(f.clause.replace(/^НП /, '')));
}

/**
 * Номера пунктов в ответе, которых нет среди фрагментов (ИИ «придумал» пункт). Такой ответ не показываем.
 * Ссылки на формулы «(6.5)» и таблицы не проверяем — только «п. X.Y».
 */
export function unknownClauses(answer: string, fragments: readonly NormFragment[]): string[] {
  const known = fragments.flatMap((f) => {
    const c = f.clause.replace(/^НП /, '');
    const range = /^([\dA-ZА-ЯЁ.]+)–([\dA-ZА-ЯЁ.]+)$/.exec(c);
    return range ? [c, range[1], range[2]] : [c];
  });
  const mentioned = [...answer.matchAll(/п\.\s*([A-ZА-ЯЁ]{0,2}\.?\d+(?:\.\d+)*)/g)].map((m) => m[1]);
  // Пункт внутри диапазона «3.1–3.5» и подпункты фрагмента («6.2.3» → «6.2.3(2)») считаем известными.
  // Номер, который просто встречается в тексте фрагмента («см. 3.4.1(1)»), тоже взят из фрагментов.
  return [...new Set(mentioned)].filter(
    (c) =>
      !known.some((k) => k === c || c.startsWith(`${k}.`) || k.startsWith(`${c}.`)) &&
      !inRange(c, fragments) &&
      !fragments.some((f) => new RegExp(`(^|[^\\d.])${c.replace(/\./g, '\\.')}(?![\\d])`).test(f.text)),
  );
}

function inRange(clause: string, fragments: readonly NormFragment[]): boolean {
  const num = (s: string) => s.split('.').map(Number);
  const cmp = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
    return 0;
  };
  if (!/^\d+(\.\d+)*$/.test(clause)) return false;
  return fragments.some((f) => {
    const m = /^(?:НП )?(\d+(?:\.\d+)*)–(\d+(?:\.\d+)*)$/.exec(f.clause);
    return m ? cmp(num(clause), num(m[1])) >= 0 && cmp(num(clause), num(m[2])) <= 0 : false;
  });
}

// ---- кэш пересказов на диске ----

export interface SummaryStore {
  get(key: string): string | undefined;
  set(key: string, summary: string): void;
}

export function createFileSummaryStore(path: string): SummaryStore {
  let data: Record<string, { summary: string; created: string }> = {};
  try {
    if (existsSync(path)) data = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    data = {};
  }
  return {
    get: (key) => data[key]?.summary,
    set: (key, summary) => {
      data[key] = { summary, created: new Date().toISOString() };
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(data, null, 1));
    },
  };
}

export function createMemorySummaryStore(): SummaryStore {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k), set: (k, v) => void m.set(k, v) };
}

// ---- эмбеддинг вопроса ----

export type EmbedResult = { ok: true; vector: number[] } | { ok: false; status: number };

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
    if (!res.ok) return { ok: false, status: res.status };
    const data = (await res.json()) as { embedding?: { values?: number[] } };
    const v = data.embedding?.values;
    if (!Array.isArray(v) || v.length !== dims) return { ok: false, status: 502 };
    const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    return { ok: true, vector: v.map((x) => x / n) };
  } catch {
    return { ok: false, status: 0 };
  }
}
