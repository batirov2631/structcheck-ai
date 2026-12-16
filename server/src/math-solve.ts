/**
 * «Решение по фото» (2026-12-16): ИИ решает распознанный пример по шагам — любой тип
 * (выражения, уравнения, системы, дроби, производные, интегралы, текстовые задачи).
 * Ответ строго JSON: шаги отдельными строками и итог в строгом виде:
 *   number — число; roots — список корней одной переменной; text — иначе.
 * Итог ПРОВЕРЯЕТ КОД в приложении (пересчёт калькулятором, подстановка корней) — ИИ не верим на слово.
 * Текст задачи не кэшируется и не пишется в лог. Чистые функции — их проверяют тесты.
 */

import { MAX_MATH_EXPRESSION, type MathKind } from './math-photo.ts';

export const MAX_SOLVE_STEPS = 20;
const MAX_STEP_LENGTH = 400;
const MAX_ROOTS = 10;

export type MathAnswer =
  | { kind: 'number'; value: number; unit?: string }
  | { kind: 'roots'; variable: string; values: number[] }
  | { kind: 'text'; text: string };

export interface MathSolution {
  steps: string[];
  answer: MathAnswer;
}

export type MathSolveRequest = { problem: string; type: MathKind };

export function parseMathSolveRequest(body: unknown): { ok: true; value: MathSolveRequest } | { ok: false; message: string } {
  if (typeof body !== 'object' || body === null) return { ok: false, message: 'Пустой запрос' };
  const b = body as Record<string, unknown>;
  const problem = typeof b.problem === 'string' ? b.problem.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';
  if (problem === '') return { ok: false, message: 'Нет примера' };
  if (problem.length > MAX_MATH_EXPRESSION) return { ok: false, message: `Пример длиннее ${MAX_MATH_EXPRESSION} знаков` };
  const type: MathKind = b.type === 'expression' || b.type === 'equation' ? b.type : 'other';
  return { ok: true, value: { problem, type } };
}

export const MATH_SOLVE_SYSTEM_PROMPT =
  'Ты решаешь школьные и вузовские математические примеры по шагам, кратко и без ошибок. Отвечаешь по-русски. Возвращаешь только JSON.';

const KIND_HINT: Record<MathKind, string> = {
  expression: 'Это числовое выражение — вычисли его.',
  equation: 'Это уравнение (или неравенство) — найди все решения.',
  other: 'Это задача (система, дробь, производная, интеграл, текстовая задача и т. п.) — реши её.',
};

export function buildMathSolvePrompt(req: MathSolveRequest): string {
  return [
    `Пример: ${req.problem}`,
    KIND_HINT[req.type],
    '',
    'Поле "steps" — шаги решения, каждый шаг отдельной строкой массива, коротко (до 15 шагов), без приветствия и без итоговой фразы «Ответ».',
    'Записывай формулы простым текстом: × ÷ − ², √, дроби через /, десятичная запятая.',
    '',
    'Итог — в строгом виде:',
    '- "answerKind": "number" — если ответ одно число; тогда "answerNumber" — это число (десятичная точка, без округления сверх 6 знаков),',
    '  "answerUnit" — единица измерения, если она есть в задаче (например "км/ч"), иначе пусто.',
    '- "answerKind": "roots" — если ответ — корни уравнения с одной переменной; "answerVariable" — имя переменной (например "x"),',
    '  "answerRoots" — все действительные корни числами; если действительных корней нет — пустой список [].',
    '- "answerKind": "text" — во всех остальных случаях (система, функция, интеграл, интервал, неравенство); "answerText" — итог коротко.',
    'Если ответ число, но не точное (π, √2) — "answerNumber" с 6 знаками после точки.',
  ].join('\n');
}

export const MATH_SOLVE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    steps: { type: 'ARRAY', items: { type: 'STRING' } },
    answerKind: { type: 'STRING', enum: ['number', 'roots', 'text'] },
    answerNumber: { type: 'NUMBER', nullable: true },
    answerUnit: { type: 'STRING', nullable: true },
    answerVariable: { type: 'STRING', nullable: true },
    answerRoots: { type: 'ARRAY', items: { type: 'NUMBER' }, nullable: true },
    answerText: { type: 'STRING', nullable: true },
  },
  required: ['steps', 'answerKind'],
} as const;

export const MATH_SOLVE_GENERATION_CONFIG = {
  responseMimeType: 'application/json',
  responseSchema: MATH_SOLVE_RESPONSE_SCHEMA,
  temperature: 0,
  maxOutputTokens: 2048,
};

export function buildMathSolveContents(req: MathSolveRequest) {
  return [{ role: 'user', parts: [{ text: buildMathSolvePrompt(req) }] }];
}

const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

/**
 * Ответ Gemini → проверенная форма. Странный итог превращается в text (его проверить нельзя),
 * число не число — тоже text. null — ответ не JSON или без шагов и без итога.
 */
export function parseMathSolveResponse(text: string): MathSolution | null {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data: unknown;
  try {
    data = JSON.parse(cleaned);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  const steps = (Array.isArray(d.steps) ? d.steps : [])
    .filter((s): s is string => typeof s === 'string')
    .map((s) => clean(s).slice(0, MAX_STEP_LENGTH))
    .filter((s) => s !== '' && !/^ответ\s*[:—-]/i.test(s))
    .slice(0, MAX_SOLVE_STEPS);

  const answerText = typeof d.answerText === 'string' ? clean(d.answerText).slice(0, 300) : '';
  let answer: MathAnswer | null = null;
  if (d.answerKind === 'number' && typeof d.answerNumber === 'number' && Number.isFinite(d.answerNumber)) {
    const unit = typeof d.answerUnit === 'string' ? clean(d.answerUnit).slice(0, 20) : '';
    answer = unit ? { kind: 'number', value: d.answerNumber, unit } : { kind: 'number', value: d.answerNumber };
  } else if (d.answerKind === 'roots' && Array.isArray(d.answerRoots)) {
    const values = d.answerRoots.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)).slice(0, MAX_ROOTS);
    const variable = typeof d.answerVariable === 'string' && /^[a-zA-Z]$/.test(d.answerVariable.trim()) ? d.answerVariable.trim() : 'x';
    if (values.length === d.answerRoots.length) answer = { kind: 'roots', variable, values };
  }
  if (!answer && answerText !== '') answer = { kind: 'text', text: answerText };
  if (!answer) {
    if (steps.length === 0) return null;
    answer = { kind: 'text', text: steps[steps.length - 1] };
  }
  return { steps, answer };
}
