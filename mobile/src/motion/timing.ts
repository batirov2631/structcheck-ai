/**
 * Чистые функции для анимаций: замедление, «досчёт» чисел, задержка «лесенкой»,
 * направление сдвига при свайпе, вибрация по итогу. Без React — их проверяют тесты.
 */

/** Длительность заполнения полос и «досчёта» чисел на экране результата, мс. */
export const FILL_MS = 600;
/** Шаг появления пар на экране проверки импорта, мс. */
export const STAGGER_STEP_MS = 40;
/** Сколько первых элементов появляются «лесенкой»; остальные — сразу вместе с последним. */
export const STAGGER_MAX = 10;
/** Сдвиг списка пар при смене дня, точки. */
export const DAY_SHIFT = 24;

/** Плавное замедление к концу: быстро в начале, мягко в конце. t от 0 до 1. */
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) ** 3;
}

/**
 * Число на шаге «досчёта»: от 0 до target по замедлению.
 * Целые проценты — целыми; на последнем шаге — ровно target (никаких 99 вместо 100).
 */
export function countUpValue(target: number, elapsedMs: number, durationMs = FILL_MS): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) return target;
  if (elapsedMs <= 0) return 0;
  return Math.round(target * easeOutCubic(elapsedMs / durationMs));
}

/** Задержка появления элемента с номером index: 0, 40, 80… не дальше STAGGER_MAX-го. */
export function staggerDelay(index: number, step = STAGGER_STEP_MS, max = STAGGER_MAX): number {
  return Math.min(Math.max(0, index), max) * step;
}

/**
 * Откуда приезжает список нового дня: выбрали день правее (или свайп влево) — справа (+),
 * левее — слева (−), тот же день или первый показ — без сдвига.
 */
export function dayEnterOffset(from: number | null, to: number, distance = DAY_SHIFT): number {
  if (from === null || from === to) return 0;
  return to > from ? distance : -distance;
}

export type VerdictHaptic = 'success' | 'warning' | null;

/** Вибрация на экране результата: проходит — «успех», не проходит — «предупреждение», не проверено — нет. */
export function verdictHaptic(verdict: 'ok' | 'fail' | string): VerdictHaptic {
  if (verdict === 'ok') return 'success';
  if (verdict === 'fail') return 'warning';
  return null;
}

/** Ширина заполненной части полосы, %: не меньше 0 и не больше 100 (перегруз 180 % — полоса целиком). */
export function barWidth(percent: number | null): number {
  if (percent === null || !Number.isFinite(percent)) return 0;
  return Math.min(100, Math.max(0, percent));
}
