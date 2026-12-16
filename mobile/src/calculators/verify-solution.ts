/**
 * Проверка ответа ИИ кодом («Решение по фото», 2026-12-16). ИИ решает любой пример, но итог
 * проверяет наш разборщик выражений (expression.ts, без eval), где это возможно:
 *   числовое выражение — калькулятор пересчитывает и сравнивает с ответом ИИ;
 *   уравнение с одной переменной — каждый корень подставляется в обе части;
 *   иначе — проверить нельзя («Решение ИИ — проверьте»).
 * Чистые функции — их проверяют тесты.
 */

import { calculate, formatNumber } from './expression';

export type MathAnswer =
  | { kind: 'number'; value: number; unit?: string }
  | { kind: 'roots'; variable: string; values: number[] }
  | { kind: 'text'; text: string };

export interface MathSolution {
  steps: string[];
  answer: MathAnswer;
}

export type Verification =
  /** Калькулятор посчитал то же — ✓ Проверено калькулятором. */
  | { kind: 'calc-ok'; value: number }
  /** Калькулятор посчитал иначе — «ИИ ошибся, верный ответ: …». */
  | { kind: 'calc-wrong'; value: number }
  /** Все корни подходят — ✓ Проверено подстановкой. */
  | { kind: 'subst-ok' }
  /** Какой-то корень не подходит — «Ответ не проходит проверку». */
  | { kind: 'subst-fail'; bad: number[] }
  /** Проверить кодом нельзя — «Решение ИИ — проверьте». */
  | { kind: 'unchecked' };

export const VERIFY_TEXT = {
  calcOk: '✓ Проверено калькулятором',
  calcWrong: (v: number) => `ИИ ошибся, верный ответ: ${formatNumber(v)}`,
  substOk: '✓ Проверено подстановкой',
  substFail: 'Ответ не проходит проверку',
  unchecked: 'Решение ИИ — проверьте',
};

/** Сколько знаков после точки у числа (36.5 → 1; 0.333333 → 6; 1e-7 → 7). */
export function decimalsOf(v: number): number {
  const s = String(v);
  const e = /e-(\d+)$/.exec(s);
  if (e) return Number(e[1]) + (s.split('e')[0].split('.')[1]?.length ?? 0);
  return s.split('.')[1]?.length ?? 0;
}

/** Совпадает ли ответ ИИ с точным значением с учётом его округления: 0,333333 ≈ 1/3, но 36 ≠ 36,5. */
export function sameNumber(ai: number, exact: number): boolean {
  const eps = 1e-9 * Math.max(1, Math.abs(exact));
  if (Math.abs(ai - exact) <= eps) return true;
  const d = Math.min(decimalsOf(ai), 15);
  return Math.abs(Number(exact.toFixed(d)) - ai) <= eps;
}

/** Число из текста итога («x = 4», «≈ 36,5») — последнее число; нет — null. */
export function numberFromText(text: string): number | null {
  const m = text.replace(/(\d)\s(?=\d{3}\b)/g, '$1').match(/[−-]?\d+(?:[.,]\d+)?/g);
  if (!m) return null;
  const v = Number(m[m.length - 1].replace('−', '-').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

/** Слова, которые знает калькулятор, — не переменные. */
const KNOWN_WORDS = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'sqrt', 'pi', 'e']);
const TRIG = /sin|cos|tan/;

/** Число для подстановки в строку калькулятора, без «1e-7». */
function numberText(v: number): string {
  const s = String(Number(v.toPrecision(12)));
  return s.includes('e') ? v.toFixed(14).replace(/0+$/, '').replace(/\.$/, '') : s;
}

/**
 * Уравнение с одной переменной: «левая = правая», одна буква-переменная (не e), без sin/cos/tan
 * (непонятно, градусы или радианы). Иначе null.
 */
export function splitEquation(text: string): { left: string; right: string; variable: string } | null {
  if (/[<>≤≥≠]/.test(text)) return null;
  const parts = text.split('=');
  if (parts.length !== 2 || parts[0].trim() === '' || parts[1].trim() === '') return null;
  if (TRIG.test(text)) return null;
  const words = (text.match(/[a-zA-Z]+/g) ?? []).filter((w) => !KNOWN_WORDS.has(w));
  const vars = new Set(words);
  if (vars.size !== 1) return null;
  const variable = [...vars][0];
  if (variable.length !== 1) return null;
  return { left: parts[0], right: parts[1], variable };
}

/** Подставить значение переменной: «2x+3» с x = 4 → «2(4)+3». */
export function substitute(side: string, variable: string, value: number): string {
  return side.replace(/[a-zA-Z]+/g, (w) => (w === variable ? `(${numberText(value)})` : w));
}

/** Левая минус правая при значении переменной; не считается — null. */
function residual(eq: { left: string; right: string; variable: string }, v: number): { diff: number; scale: number } | null {
  const l = calculate(substitute(eq.left, eq.variable, v), 'rad');
  const r = calculate(substitute(eq.right, eq.variable, v), 'rad');
  if (!l.ok || !r.ok) return null;
  return { diff: l.value - r.value, scale: Math.max(1, Math.abs(l.value), Math.abs(r.value)) };
}

/**
 * Корень подходит: обе части равны (с допуском) или — если ИИ округлил корень (2 знака и больше) —
 * точный корень лежит рядом: на отрезке ± половина последнего знака левая минус правая меняет знак.
 */
export function rootFits(eq: { left: string; right: string; variable: string }, root: number): boolean {
  const at = residual(eq, root);
  if (at && Math.abs(at.diff) <= 1e-9 * at.scale) return true;
  const d = decimalsOf(root);
  if (d < 1) return false;
  const h = 0.5 * 10 ** -Math.min(d, 15);
  const lo = residual(eq, root - h);
  const hi = residual(eq, root + h);
  return !!lo && !!hi && lo.diff * hi.diff <= 0;
}

/** Проверить ответ ИИ кодом там, где можно. */
export function verifySolution(problem: string, answer: MathAnswer): Verification {
  const text = problem.trim();

  // Числовое выражение: считает калькулятор.
  if (!text.includes('=')) {
    const calc = calculate(text);
    if (calc.ok) {
      const ai = answer.kind === 'number' ? answer.value : answer.kind === 'text' ? numberFromText(answer.text) : null;
      return ai !== null && sameNumber(ai, calc.value) ? { kind: 'calc-ok', value: calc.value } : { kind: 'calc-wrong', value: calc.value };
    }
    return { kind: 'unchecked' };
  }

  // Уравнение с одной переменной: подстановка корней.
  const eq = splitEquation(text);
  if (!eq) return { kind: 'unchecked' };
  const roots = answer.kind === 'roots' ? answer.values : answer.kind === 'number' ? [answer.value] : null;
  if (!roots || roots.length === 0) return { kind: 'unchecked' }; // «нет корней» подстановкой не проверить
  const bad = roots.filter((r) => !rootFits(eq, r));
  return bad.length === 0 ? { kind: 'subst-ok' } : { kind: 'subst-fail', bad };
}

/** Итог крупно: число, «x = 4», «x₁ = 2; x₂ = 3», «Нет действительных корней» или текст. */
export function answerText(a: MathAnswer): string {
  if (a.kind === 'number') return a.unit ? `${formatNumber(a.value)} ${a.unit}` : formatNumber(a.value);
  if (a.kind === 'text') return a.text;
  if (a.values.length === 0) return 'Нет действительных корней';
  if (a.values.length === 1) return `${a.variable} = ${formatNumber(a.values[0])}`;
  const sub = '₀₁₂₃₄₅₆₇₈₉';
  return a.values.map((v, i) => `${a.variable}${String(i + 1).replace(/\d/g, (c) => sub[Number(c)])} = ${formatNumber(v)}`).join('; ');
}

/** Ответ сервера /api/math-solve → решение; что-то не так — null. Странный итог — text. */
export function parseSolveBody(data: unknown): MathSolution | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as { steps?: unknown; answer?: unknown };
  const steps = Array.isArray(d.steps) ? d.steps.filter((s): s is string => typeof s === 'string' && s.trim() !== '').map((s) => s.trim()) : [];
  const a = d.answer as Record<string, unknown> | null | undefined;
  if (!a || typeof a !== 'object') return null;
  if (a.kind === 'number' && typeof a.value === 'number' && Number.isFinite(a.value)) {
    const unit = typeof a.unit === 'string' ? a.unit.trim().slice(0, 20) : '';
    return { steps, answer: unit ? { kind: 'number', value: a.value, unit } : { kind: 'number', value: a.value } };
  }
  if (a.kind === 'roots' && Array.isArray(a.values) && a.values.every((v) => typeof v === 'number' && Number.isFinite(v))) {
    const variable = typeof a.variable === 'string' && /^[a-zA-Z]$/.test(a.variable) ? a.variable : 'x';
    return { steps, answer: { kind: 'roots', variable, values: a.values as number[] } };
  }
  if (a.kind === 'text' && typeof a.text === 'string' && a.text.trim() !== '') return { steps, answer: { kind: 'text', text: a.text.trim() } };
  return null;
}
