/**
 * Формулы для «хода расчёта»: простая разметка «текст + дробь».
 * Из неё одинаково рисуются экран (components/formula-view.tsx) и PDF (report/html.ts),
 * и строится текст для VoiceOver. Степени пишем символами: L², L⁴, 10⁻⁵.
 *
 *   ['M = ', frac('q · L²', '8')]   →   M = q·L²
 *                                          ─────
 *                                            8
 */

export interface Fraction {
  frac: [Formula, Formula];
}
export type FormulaPart = string | Fraction;
export type Formula = FormulaPart[];

/** Дробь: числитель над чертой, знаменатель под ней. */
export function frac(numerator: Formula | string, denominator: Formula | string): Fraction {
  const f = (x: Formula | string): Formula => (typeof x === 'string' ? [x] : x);
  return { frac: [f(numerator), f(denominator)] };
}

export function isFraction(part: FormulaPart): part is Fraction {
  return typeof part !== 'string';
}

function needsParens(f: Formula): boolean {
  const text = formulaToText(f);
  return /[+\-−·×/ ]/.test(text.trim());
}

/** Формула одной строкой: «M = (q · L²) / 8». Для VoiceOver и простого текста. */
export function formulaToText(f: Formula): string {
  return f
    .map((p) => {
      if (!isFraction(p)) return p;
      const [num, den] = p.frac;
      const n = formulaToText(num);
      const d = formulaToText(den);
      return `${needsParens(num) ? `(${n})` : n} / ${needsParens(den) ? `(${d})` : d}`;
    })
    .join('');
}

/** Один шаг расчёта. */
export interface CalcStep {
  /** Что считаем: «Изгибающий момент M_max». */
  title: string;
  /** Формула в общем виде. */
  formula: Formula;
  /** Та же формула с подставленными числами. */
  substituted: Formula;
  /** Итог шага. */
  value: number;
  unit?: string;
  /** Знаков после запятой в итоге (по умолчанию 3). */
  digits?: number;
  /** Если шаг даёт один из результатов калькулятора — его ключ (для проверки тестами). */
  outputKey?: string;
}
