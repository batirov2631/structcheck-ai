/**
 * «Расчёт лестницы» — учебный расчёт по формуле (не по нормам), решение автора 2026-12-16.
 *
 *  - Число подъёмов n — наименьшее, при котором высота ступени h = H / n не больше h_max.
 *  - Ширина проступи по формуле Блонделя: 2h + b = 630 мм → b = 630 − 2h; допуск 2h + b — 600–640 мм.
 *  - Горизонтальная проекция марша: (n − 1) проступей, L = (n − 1) · b.
 *  - Уклон: α = arctan(h / b) в градусах и 1 : m, где m = b / h.
 *
 * Оценки «удобно / круто / полого» нет — так решил автор. Чистые функции — их проверяют тесты.
 */

import { frac, type CalcStep } from '../../calculators/formula';
import { formatNumber, num } from '../../calculators/engine';

/** Формула Блонделя: 2h + b, мм. */
export const BLONDEL = { target: 630, min: 600, max: 640 } as const;

/** Желаемая высота ступени по умолчанию, мм. */
export const DEFAULT_RISER = { min: 150, max: 170 } as const;

export interface StairsInput {
  /** Высота этажа H, мм. */
  floorHeight: number;
  /** Желаемая высота ступени, мм. */
  riserMin: number;
  riserMax: number;
}

export interface StairsResult {
  /** Число подъёмов n. */
  risers: number;
  /** Фактическая высота ступени h, мм. */
  h: number;
  /** Ширина проступи b, мм. */
  b: number;
  /** 2h + b, мм. */
  blondel: number;
  blondelOk: boolean;
  /** Проступей в марше: n − 1. */
  treads: number;
  /** Горизонтальная проекция марша, мм. */
  projection: number;
  slopeDeg: number;
  /** m в «1 : m». */
  slopeRatio: number;
  /** h попала в желаемый диапазон. */
  riserInRange: boolean;
  steps: CalcStep[];
}

export type StairsOutcome =
  | { ok: true; result: StairsResult }
  | { ok: false; errors: Partial<Record<keyof StairsInput, string>>; message?: string };

export function calcStairs(input: StairsInput): StairsOutcome {
  const errors: Partial<Record<keyof StairsInput, string>> = {};
  const { floorHeight: H, riserMin, riserMax } = input;
  if (!Number.isFinite(H) || H <= 0) errors.floorHeight = 'Больше 0, например 3000';
  if (!Number.isFinite(riserMin) || riserMin <= 0) errors.riserMin = 'Больше 0, например 150';
  if (!Number.isFinite(riserMax) || riserMax <= 0) errors.riserMax = 'Больше 0, например 170';
  else if (Number.isFinite(riserMin) && riserMax < riserMin) errors.riserMax = 'Не меньше, чем «от»';
  else if (2 * riserMax >= BLONDEL.target) errors.riserMax = `Меньше ${BLONDEL.target / 2} мм — иначе проступь не получится`;
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  // Наименьшее n, при котором H / n ≤ h_max (поправка — чтобы 3400 / 170 = 20 не стало 21 из-за округления).
  const risers = Math.max(1, Math.ceil(H / riserMax - 1e-9));
  const h = H / risers;
  const b = BLONDEL.target - 2 * h;
  const blondel = 2 * h + b;
  const blondelOk = blondel >= BLONDEL.min && blondel <= BLONDEL.max;
  const treads = risers - 1;
  const projection = treads * b;
  const slopeDeg = (Math.atan(h / b) * 180) / Math.PI;
  const slopeRatio = b / h;
  const riserInRange = h >= riserMin - 1e-9 && h <= riserMax + 1e-9;

  const steps: CalcStep[] = [
    {
      title: 'Число подъёмов',
      formula: ['n = ⌈', frac('H', 'h_max'), '⌉ — наименьшее, при котором h ≤ h_max'],
      substituted: ['n = ⌈', frac(num(H), num(riserMax)), `⌉ = ⌈${formatNumber(H / riserMax, 3)}⌉`],
      value: risers,
      digits: 0,
    },
    {
      title: 'Фактическая высота ступени',
      formula: ['h = ', frac('H', 'n')],
      substituted: ['h = ', frac(num(H), String(risers))],
      value: h,
      unit: 'мм',
      digits: 1,
    },
    {
      title: 'Ширина проступи (формула Блонделя)',
      formula: ['b = 630 − 2h'],
      substituted: [`b = 630 − 2 · ${formatNumber(h, 3)}`],
      value: b,
      unit: 'мм',
      digits: 1,
    },
    {
      title: `Проверка: 2h + b (допуск ${BLONDEL.min}–${BLONDEL.max} мм)`,
      formula: ['2h + b'],
      substituted: [`2 · ${formatNumber(h, 3)} + ${formatNumber(b, 3)}`],
      value: blondel,
      unit: 'мм',
      digits: 1,
    },
    {
      title: 'Горизонтальная проекция марша (n − 1 проступей)',
      formula: ['L = (n − 1) · b'],
      substituted: [`L = ${treads} · ${formatNumber(b, 3)}`],
      value: projection,
      unit: 'мм',
      digits: 1,
    },
    {
      title: 'Уклон в градусах',
      formula: ['α = arctan', frac('h', 'b')],
      substituted: ['α = arctan', frac(formatNumber(h, 3), formatNumber(b, 3))],
      value: slopeDeg,
      unit: '°',
      digits: 1,
    },
    {
      title: 'Уклон 1 : m',
      formula: ['m = ', frac('b', 'h')],
      substituted: ['m = ', frac(formatNumber(b, 3), formatNumber(h, 3))],
      value: slopeRatio,
      digits: 2,
    },
  ];

  return {
    ok: true,
    result: { risers, h, b, blondel, blondelOk, treads, projection, slopeDeg, slopeRatio, riserInRange, steps },
  };
}

/** «2h + b = 630 мм — в допуске 600–640» / «… — вне допуска 600–640». */
export function blondelText(r: Pick<StairsResult, 'blondel' | 'blondelOk'>): string {
  return `2h + b = ${formatNumber(r.blondel, 1)} мм — ${r.blondelOk ? 'в допуске' : 'вне допуска'} ${BLONDEL.min}–${BLONDEL.max}`;
}

/** «1 : 1,78». */
export function slopeRatioText(m: number): string {
  return `1 : ${formatNumber(m, 2)}`;
}

/** Пример автора: этаж 3000 мм. */
export const STAIRS_EXAMPLE = { floorHeight: '3000', riserMin: '150', riserMax: '170' };
