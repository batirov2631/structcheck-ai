/**
 * Раскладки калькулятора (2026-12-16):
 *   «Обычный» — ровно как калькулятор iPhone, 4 × 5;
 *   «Инженерный» — над цифрами блок функций 7 × 2 (кнопки меньше), цифры те же.
 * Вибрация — только на «⌫» и «AC» (HAPTIC_KEYS); визуальный отклик — на всех кнопках.
 * Выбор режима запоминается на телефоне (structcheck.calcMode), по умолчанию «Обычный».
 * Чистые данные и функции — их проверяют тесты.
 */

import type { CalcKey } from './calc-input';

export type CalcMode = 'basic' | 'scientific';
export type PadKey = CalcKey | '=' | 'mode';
export type KeyKind = 'digit' | 'fn' | 'op';

export interface KeyDef {
  key: PadKey;
  label: string;
  kind: KeyKind;
  /** Подпись для VoiceOver, если отличается от label. */
  a11y?: string;
}

const k = (key: PadKey, label: string, kind: KeyKind, a11y?: string): KeyDef => ({ key, label, kind, a11y });

/** «Обычный»: ⌫ AC % ÷ / 7 8 9 × / 4 5 6 − / 1 2 3 + / ± 0 , = («⌫» первой — решение автора 2026-12-16). */
export const BASIC_ROWS: readonly (readonly KeyDef[])[] = [
  [k('⌫', '⌫', 'fn', 'Стереть'), k('C', 'AC', 'fn', 'Очистить всё'), k('%', '%', 'fn', 'Процент'), k('÷', '÷', 'op', 'Разделить')],
  [k('7', '7', 'digit'), k('8', '8', 'digit'), k('9', '9', 'digit'), k('×', '×', 'op', 'Умножить')],
  [k('4', '4', 'digit'), k('5', '5', 'digit'), k('6', '6', 'digit'), k('−', '−', 'op', 'Минус')],
  [k('1', '1', 'digit'), k('2', '2', 'digit'), k('3', '3', 'digit'), k('+', '+', 'op', 'Плюс')],
  [k('±', '±', 'digit', 'Сменить знак'), k('0', '0', 'digit'), k(',', ',', 'digit', 'Запятая'), k('=', '=', 'op', 'Равно')],
];

/** «Инженерный»: блок функций над цифрами. */
export const FUNCTION_ROWS: readonly (readonly KeyDef[])[] = [
  [
    k('mode', 'Град', 'fn', 'Градусы или радианы'),
    k('sin', 'sin', 'fn'),
    k('cos', 'cos', 'fn'),
    k('tan', 'tan', 'fn'),
    k('ln', 'ln', 'fn', 'Натуральный логарифм'),
    k('log', 'log', 'fn', 'Десятичный логарифм'),
    k('π', 'π', 'fn', 'Пи'),
  ],
  [
    k('²', 'x²', 'fn', 'Квадрат'),
    k('^', 'xʸ', 'fn', 'Степень'),
    k('√', '√', 'fn', 'Корень'),
    k('ⁿ√', 'ⁿ√', 'fn', 'Корень n-й степени'),
    k('(', '(', 'fn', 'Открыть скобку'),
    k(')', ')', 'fn', 'Закрыть скобку'),
    k('e', 'e', 'fn', 'Число e'),
  ],
];

/** Кнопки с лёгкой вибрацией (решение автора 2026-12-16): только «⌫» и «AC». */
export const HAPTIC_KEYS: ReadonlySet<PadKey> = new Set<PadKey>(['⌫', 'C']);

export const CALC_MODE_KEY = 'structcheck.calcMode';
export const CALC_MODE_LABELS: Record<CalcMode, string> = { basic: 'Обычный', scientific: 'Инженерный' };

/** Из памяти: всё, кроме «scientific», — «Обычный» (по умолчанию). */
export function parseCalcMode(raw: string | null): CalcMode {
  return raw === 'scientific' ? 'scientific' : 'basic';
}

/** Хранилище (AsyncStorage на телефоне; в тестах — память). */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export async function loadCalcMode(store: KeyValueStore): Promise<CalcMode> {
  try {
    return parseCalcMode(await store.getItem(CALC_MODE_KEY));
  } catch {
    return 'basic';
  }
}

export async function saveCalcMode(store: KeyValueStore, mode: CalcMode): Promise<void> {
  try {
    await store.setItem(CALC_MODE_KEY, mode);
  } catch {
    // не запомнили — не страшно, в следующий раз будет «Обычный»
  }
}

/**
 * Какая операция подсвечена (белая с оранжевым знаком, как на iPhone): последний знак выражения,
 * пока не введено следующее число. После «=» — ничего.
 */
export function activeOperator(expr: string, justEvaluated: boolean): '+' | '−' | '×' | '÷' | null {
  if (justEvaluated) return null;
  const last = expr.slice(-1);
  // «5×−» — минус после знака означает отрицательное число: подсвечен «×».
  if (last === '−' && /[×÷+^]$/.test(expr.slice(0, -1))) return expr.slice(-2, -1) as '×' | '÷' | '+';
  return last === '+' || last === '−' || last === '×' || last === '÷' ? last : null;
}
