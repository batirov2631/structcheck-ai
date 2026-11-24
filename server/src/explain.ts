/**
 * «Объяснить с ИИ» (POST /api/explain): результат проверки балки → объяснение простыми словами.
 * Считает приложение (код по формулам норм); ИИ только пересказывает (правило 1 CLAUDE.md):
 *  - фрагменты норм берём по номерам пунктов из хода расчёта — без эмбеддингов, лимит не тратится;
 *  - ИИ ссылается только на пункты из фрагментов (unknownClauses в rag.ts);
 *  - ИИ не пересчитывает: каждое число с дробной частью, процентом или единицей в ответе
 *    должно быть в присланном результате (unknownNumbers).
 * Чистые функции — их проверяют тесты.
 */

import type { NormFragment, NormsIndex } from './norms-index.ts';
import type { Role } from './prompt.ts';
import { sourceLabel } from './rag.ts';

export interface ExplainCheck {
  title: string;
  status: 'ok' | 'fail' | 'none';
  percent: number | null;
  detail: string;
}

export interface ExplainStep {
  title: string;
  text: string;
  /** «СП РК EN 1993-1-1:2005/2011, п. 6.2.5, стр. 51; …». */
  ref: string;
}

export interface ExplainRequest {
  role: Role;
  group: string;
  /** «Стальная балка 30Б1, S275». */
  title: string;
  verdict: 'ok' | 'fail' | 'unsupported';
  /** Исходные данные: «Пролёт L» — «6 м». */
  inputs: { label: string; value: string }[];
  checks: ExplainCheck[];
  steps: ExplainStep[];
  notes: string[];
}

export const MAX_EXPLAIN_BODY_BYTES = 32 * 1024;

const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max ? v.trim() : null;

function arr<T>(v: unknown, max: number, item: (x: Record<string, unknown>) => T | null): T[] | null {
  if (!Array.isArray(v) || v.length > max) return null;
  const out: T[] = [];
  for (const x of v) {
    const it = item((x ?? {}) as Record<string, unknown>);
    if (it === null) return null;
    out.push(it);
  }
  return out;
}

export type ParsedExplain = { ok: true; value: ExplainRequest } | { ok: false; message: string };

export function parseExplainRequest(body: unknown): ParsedExplain {
  if (typeof body !== 'object' || body === null) return { ok: false, message: 'Пустой запрос' };
  const b = body as Record<string, unknown>;
  const role = b.role === 'student' || b.role === 'specialist' ? b.role : null;
  const group = str(b.group, 100);
  const title = str(b.title, 120);
  const verdict = b.verdict === 'ok' || b.verdict === 'fail' || b.verdict === 'unsupported' ? b.verdict : null;
  const inputs = arr(b.inputs, 20, (x) => {
    const label = str(x.label, 80);
    const value = str(x.value, 60);
    return label && value ? { label, value } : null;
  });
  const checks = arr<ExplainCheck>(b.checks, 5, (x) => {
    const t = str(x.title, 40);
    const detail = str(x.detail, 200);
    const status = x.status === 'ok' || x.status === 'fail' || x.status === 'none' ? x.status : null;
    const percent = x.percent === null ? null : typeof x.percent === 'number' && Number.isFinite(x.percent) ? x.percent : undefined;
    return t && detail && status && percent !== undefined ? { title: t, status, percent, detail } : null;
  });
  const steps = arr(b.steps, 12, (x) => {
    const t = str(x.title, 80);
    const text = str(x.text, 800);
    const ref = str(x.ref, 400);
    return t && text && ref ? { title: t, text, ref } : null;
  });
  const notesOk = Array.isArray(b.notes) && b.notes.length <= 10 && b.notes.every((n) => typeof n === 'string' && n.length <= 400);

  if (!role || !group || !title || !verdict || !inputs || !checks || !steps || !notesOk) {
    return { ok: false, message: 'Неправильные данные расчёта' };
  }
  return { ok: true, value: { role, group, title, verdict, inputs, checks, steps, notes: b.notes as string[] } };
}

// ---------- фрагменты норм по номерам пунктов ----------

export interface ClauseRef {
  /** «СП РК EN 1993-1-1» — номер документа без года. */
  doc: string;
  /** «6.2.6». */
  clause: string;
}

/** Номер документа без года: «СП РК EN 1993-1-1:2005/2011» → «СП РК EN 1993-1-1». */
export function docBase(number: string): string {
  return number.split(':')[0].trim();
}

/**
 * Ссылки из хода расчёта → пункты документов.
 * «СП РК EN 1993-1-1:2005/2011, п. 6.2.6(1)–(3), формулы …; НТП …, п. 9.2, пример 28» → [{СП…, 6.2.6}, {НТП…, 9.2}].
 * Таблицы («Таблица 5.2») пунктами не считаем — они есть в тексте пункта 5.5.2.
 */
export function clauseRefs(steps: readonly ExplainStep[]): ClauseRef[] {
  const out: ClauseRef[] = [];
  for (const s of steps) {
    for (const part of s.ref.split(';')) {
      const m = /^\s*(.+?),\s*п\.\s*(\d+(?:\.\d+)*)/.exec(part);
      if (!m) continue;
      const ref = { doc: docBase(m[1]), clause: m[2] };
      if (!out.some((r) => r.doc === ref.doc && r.clause === ref.clause)) out.push(ref);
    }
  }
  return out;
}

/** Пункты из произвольного текста (сводка расчёта в чате): «… [СП РК EN 1993-1-1:2005/2011, п. 6.2.6(1), стр. 51] …». */
export function clauseRefsInText(text: string): ClauseRef[] {
  const out: ClauseRef[] = [];
  for (const m of text.matchAll(/((?:СП РК|СН РК|НТП РК)[^,;[\]|\n]*?),\s*п\.\s*(\d+(?:\.\d+)*)/g)) {
    const ref = { doc: docBase(m[1]), clause: m[2] };
    if (!out.some((r) => r.doc === ref.doc && r.clause === ref.clause)) out.push(ref);
  }
  return out;
}

const nums = (c: string) => c.split('.').map(Number);
function within(clause: string, from: string, to: string): boolean {
  const cmp = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
    return 0;
  };
  return cmp(nums(clause), nums(from)) >= 0 && cmp(nums(clause), nums(to)) <= 0;
}

/** Фрагмент относится к пункту: тот же номер, подпункт («6.2.6.1»), пункт-родитель или диапазон «6.2.5–6.2.7». */
export function fragmentMatches(f: NormFragment, ref: ClauseRef): boolean {
  if (docBase(f.number) !== ref.doc || f.part !== 'main') return false;
  const c = f.clause;
  if (c === ref.clause || c.startsWith(`${ref.clause}.`)) return true;
  const range = /^(\d+(?:\.\d+)*)–(\d+(?:\.\d+)*)$/.exec(c);
  return range ? within(ref.clause, range[1], range[2]) : false;
}

/** Не больше 2 фрагментов на пункт и 8 всего — по порядку пунктов в ходе расчёта. */
export function fragmentsForRefs(index: NormsIndex, refs: readonly ClauseRef[], perClause = 2, total = 8): NormFragment[] {
  const out: NormFragment[] = [];
  for (const ref of refs) {
    const found = index.fragments.filter((f) => fragmentMatches(f, ref) && !out.includes(f)).slice(0, perClause);
    for (const f of found) if (out.length < total) out.push(f);
  }
  return out;
}

// ---------- инструкция для Gemini ----------

export const EXPLAIN_DISCLAIMER = 'Пересказ ИИ, расчёт выполнен по формулам.';

export function buildExplainSystemPrompt(role: Role): string {
  return [
    'Ты — помощник студентов и инженеров-строителей Казахстана. Ты объясняешь результат проверки стальной балки,',
    'которую уже выполнило приложение по формулам СП РК EN 1993-1-1. Сам ничего не считаешь.',
    'Правила:',
    '1. Числа бери только из блока «Результат расчёта», ровно как там записаны. Не пересчитывай, не округляй по-новому, не выводи новые числа.',
    '   Не считай запас и разницы (например, «100 % − 84 % = 16 %») — говори словами: «запас небольшой», «запас большой».',
    '2. Ссылайся только на пункты из «Найденных фрагментов норм» в формате [СП РК EN 1993-1-1:2005/2011, п. 6.2.6]. Других номеров пунктов не называй.',
    '3. Структура ответа: (а) итог одной фразой — проходит или нет и почему; (б) самая напряжённая проверка (наибольший процент) и что она значит;',
    '   (в) что можно изменить, если не проходит или запас мал: профиль, марку стали, пролёт — словами, без новых чисел; (г) какие ограничения у расчёта (из пометок).',
    '4. Коротко: до 180 слов, простыми словами, без формул в LaTeX.',
    role === 'student'
      ? '5. Пользователь — студент: поясни термины (класс сечения, несущая способность) в одном-двух словах.'
      : '5. Пользователь — специалист: по делу, без объяснения терминов.',
    'Не используй и не запрашивай личные данные.',
  ].join('\n');
}

export function buildExplainContents(r: ExplainRequest, fragments: readonly NormFragment[]) {
  const frag = fragments
    .map((f, i) => `[Фрагмент ${i + 1} — ${sourceLabel(f)}${f.edition ? ` (${f.edition})` : ''}]\n${f.text}`)
    .join('\n\n');
  const result = [
    `Расчёт: ${r.title}`,
    `Итог: ${r.verdict === 'ok' ? 'проходит' : r.verdict === 'fail' ? 'не проходит' : 'приложение не может проверить'}`,
    'Исходные данные:',
    ...r.inputs.map((x) => `- ${x.label}: ${x.value}`),
    'Проверки:',
    ...r.checks.map((c) => `- ${c.title}: ${c.status === 'ok' ? 'проходит' : c.status === 'fail' ? 'не проходит' : 'не проверено'}${c.percent === null ? '' : `, использование ${c.percent} %`}; ${c.detail}`),
    'Ход расчёта:',
    ...r.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.text} (${s.ref})`),
    'Пометки:',
    ...r.notes.map((n) => `- ${n}`),
  ].join('\n');
  return [
    {
      role: 'user',
      parts: [{ text: `Найденные фрагменты норм:\n\n${frag}\n\nРезультат расчёта (числа не пересчитывать):\n${result}\n\nОбъясни этот результат.` }],
    },
  ];
}

// ---------- защита: ИИ не пересчитывает числа ----------

/** Числа текста: «412,8» и «412.8» → 412.8. */
function numbersIn(text: string): number[] {
  return [...text.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
}

/**
 * «Расчётные» числа ответа, которых нет в присланном результате: с дробной частью, с «%» или с единицей
 * (кН, кН·м, мм, м, Н/мм²…). Номера пунктов, формул, документов и ссылки в скобках не проверяем.
 */
export function unknownNumbers(answer: string, r: ExplainRequest): string[] {
  // Общие константы — не результат расчёта: «меньше 100 %», «≤ 1,0», «0,5·Vpl,Rd».
  const known = [...numbersIn(JSON.stringify(r)), 0, 0.5, 1, 100];
  const cleaned = answer
    .replace(/\[[^\]]*\]/g, ' ') // ссылки [СП РК EN …, п. 6.2.6]
    .replace(/(СП РК|СН РК|НТП РК|EN|ГОСТ)\s*[\w.\-–:/]+/g, ' ') // номера документов
    .replace(/п\.\s*\d+(?:\.\d+)*/g, ' ') // «п. 6.2.6»
    .replace(/\(\d+\.\d+\)/g, ' ') // номера формул «(6.17)»
    .replace(/\b\d+\.\d+(?:\.\d+)+\b/g, ' '); // «6.2.6» без «п.»
  // Единица — только целым словом (после неё не буква): \b в JS с кириллицей не работает.
  const re = /(\d+(?:[.,]\d+)?)\s*(%|(?:кН·м|кНм|кН\/м|кН|Н\/мм²|Н\/мм2|МПа|мм⁴|мм³|мм²|мм|см⁴|см³|см²|м)(?![а-яёa-z]))?/gi;
  const bad: string[] = [];
  for (const m of cleaned.matchAll(re)) {
    const raw = m[1];
    const hasFraction = /[.,]/.test(raw);
    if (!hasFraction && !m[2]) continue; // «класс 1», «в 2 раза» — не расчётные числа
    const x = Number(raw.replace(',', '.'));
    if (!known.some((k) => Math.abs(k - x) <= 1e-9 * Math.max(1, Math.abs(k)))) bad.push(m[0].trim());
  }
  return [...new Set(bad)];
}
