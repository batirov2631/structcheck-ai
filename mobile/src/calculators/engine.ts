/**
 * Общая логика калькуляторов: разбор ввода, проверка полей, формат чисел,
 * заготовка для переводчиков единиц. Чистые функции — их проверяют тесты.
 */

import { frac, type CalcStep } from './formula';
import type { CalculatorDef, CalcInput, FieldDef, NumberField, OutputDef } from './types';

/** '2,5' → 2.5; ' 1 000,5 ' → 1000.5; '' / 'abc' → NaN. */
export function parseNumber(text: string): number {
  const cleaned = text.replace(/[\s  ]/g, '').replace(',', '.');
  if (cleaned === '' || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(cleaned)) return NaN;
  return Number(cleaned);
}

function checkNumber(field: NumberField, text: string): { value?: number; error?: string } {
  if (text.trim() === '') return { error: 'Введите значение' };
  const value = parseNumber(text);
  if (!Number.isFinite(value)) return { error: 'Введите число, например 2,5' };
  const range = field.range ?? 'positive';
  if (range === 'positive' && value <= 0) return { error: 'Должно быть больше 0' };
  if (range === 'nonNegative' && value < 0) return { error: 'Не может быть отрицательным' };
  if (field.integer && !Number.isInteger(value)) return { error: 'Нужно целое число' };
  return { value };
}

export interface RunResult {
  /** Ошибки по ключам полей. */
  fieldErrors: Record<string, string>;
  /** Результат, если все поля в порядке и расчёт прошёл. */
  values: Record<string, number> | null;
  /** Ошибка самого расчёта (недопустимая комбинация значений). */
  error: string | null;
  /** Ход расчёта (есть, когда есть результат). */
  steps: CalcStep[] | null;
}

/** Число для подстановки в формулу: «10», «0,2», «200 000», «9,80665». */
export function num(x: number): string {
  return formatNumber(x, 6);
}

/** Начальные значения полей — то, что видно в полях при открытии экрана. */
export function initialInputs(def: CalculatorDef): Record<string, string> {
  return Object.fromEntries(
    def.fields.map((f: FieldDef) => [f.key, f.kind === 'choice' ? f.initial : (f.initial ?? '')]),
  );
}

/** Проверить ввод и посчитать. Пустые поля — ошибка «Введите значение». */
export function runCalculator(def: CalculatorDef, raw: Record<string, string>): RunResult {
  const fieldErrors: Record<string, string> = {};
  const input: CalcInput = {};

  for (const field of def.fields) {
    const text = raw[field.key] ?? '';
    if (field.kind === 'choice') {
      if (!field.options.some((o) => o.value === text)) fieldErrors[field.key] = 'Выберите вариант';
      else input[field.key] = text;
      continue;
    }
    const checked = checkNumber(field, text);
    if (checked.error) fieldErrors[field.key] = checked.error;
    else input[field.key] = checked.value as number;
  }

  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values: null, error: null, steps: null };

  try {
    const values = def.compute(input);
    for (const out of def.outputs) {
      if (!Number.isFinite(values[out.key])) {
        return { fieldErrors, values: null, error: 'Не удалось посчитать с такими значениями', steps: null };
      }
    }
    return { fieldErrors, values, error: null, steps: def.steps(input, values) };
  } catch (e) {
    return {
      fieldErrors,
      values: null,
      error: e instanceof Error ? e.message : 'Не удалось посчитать с такими значениями',
      steps: null,
    };
  }
}

/**
 * Число для экрана: запятая, пробел между тысячами, не больше `digits` знаков
 * после запятой, лишние нули убраны. 8.4375 → '8,4375'; 509858.1 → '509 858,1'.
 * Очень маленькие и очень большие числа — в виде 1,23·10⁻⁶.
 */
export function formatNumber(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  if (x === 0) return '0';
  const abs = Math.abs(x);
  if (abs >= 1e12 || abs < Math.pow(10, -digits)) return scientific(x);

  const fixed = x.toFixed(digits);
  const [intPart, fracPart = ''] = fixed.split('.');
  const frac = fracPart.replace(/0+$/, '');
  const sign = intPart.startsWith('-') ? '-' : '';
  const digitsOnly = sign ? intPart.slice(1) : intPart;
  if (digitsOnly === '0' && frac === '') return scientific(x);
  const grouped = digitsOnly.length > 4 ? digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : digitsOnly;
  return `${sign}${grouped}${frac ? `,${frac}` : ''}`;
}

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

function scientific(x: number): string {
  const [mantissa, exp] = x.toExponential(3).split('e');
  const m = mantissa.replace(/\.?0+$/, '').replace('.', ',');
  const e = String(Number(exp)).split('').map((c) => SUPERSCRIPT[c] ?? c).join('');
  return `${m}·10${e}`;
}

export function formatOutput(out: OutputDef, value: number): string {
  const n = formatNumber(value, out.digits ?? 3);
  return out.unit ? `${n} ${out.unit}` : n;
}

// ---- заготовка для переводчиков единиц ----

export interface UnitDef {
  /** Код латиницей, например 'kN'. */
  value: string;
  /** Подпись на экране, например 'кН'. */
  label: string;
  /** Сколько базовых единиц в одной этой единице. */
  factor: number;
}

/**
 * Переводчик единиц: поле «значение», выбор «из каких единиц» и результат во всех единицах.
 * Базовая единица — любая (например, Н для силы); factor каждой единицы — в базовых.
 */
export function makeConverter(options: {
  id: string;
  title: string;
  description: string;
  units: UnitDef[];
  /** Базовая единица, в которой заданы factor (для хода расчёта), например 'Н'. */
  baseLabel: string;
  initialUnit: string;
  digits?: number;
  notes?: string[];
  formula?: string;
  example: CalculatorDef['example'];
}): CalculatorDef {
  const { units } = options;
  return {
    id: options.id,
    title: options.title,
    topic: 'units',
    description: options.description,
    formula: options.formula,
    notes: options.notes,
    fields: [
      { kind: 'number', key: 'value', label: 'Значение', range: 'any' },
      {
        kind: 'choice',
        key: 'from',
        label: 'Из единиц',
        options: units.map((u) => ({ value: u.value, label: u.label })),
        initial: options.initialUnit,
      },
    ],
    outputs: units.map((u) => ({ key: u.value, label: u.label, unit: u.label, digits: options.digits ?? 4 })),
    compute: ({ value, from }) => {
      const source = units.find((u) => u.value === from);
      if (!source) throw new Error('Неизвестная единица');
      const base = (value as number) * source.factor;
      return Object.fromEntries(units.map((u) => [u.value, base / u.factor]));
    },
    // Ход: сначала в базовую единицу (например, Н), потом из неё — в каждую единицу.
    steps: ({ value, from }, values) => {
      const source = units.find((u) => u.value === from)!;
      const base = (value as number) * source.factor;
      const k = (u: UnitDef) => `k(${u.label})`;
      return [
        {
          title: `Переводим в ${options.baseLabel}`,
          formula: [`x₀ = x · ${k(source)}`],
          substituted: [`x₀ = ${num(value as number)} · ${num(source.factor)}`],
          value: base,
          unit: options.baseLabel,
          digits: 6,
        },
        ...units.map((u) => ({
          title: `В ${u.label}`,
          formula: ['x = ', frac('x₀', k(u))],
          substituted: ['x = ', frac(num(base), num(u.factor))],
          value: values[u.value],
          unit: u.label,
          digits: options.digits ?? 4,
          outputKey: u.value,
        })),
      ];
    },
    example: options.example,
  };
}

/** Ускорение свободного падения, принятое для перевода кгс ↔ Н (определение единицы кгс). */
export const STANDARD_GRAVITY = 9.80665;
