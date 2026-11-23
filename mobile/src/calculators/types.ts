/**
 * Описание калькулятора. Каждый калькулятор — один файл, который экспортирует
 * объект CalculatorDef. Экран (app/calc/[id].tsx) рисует поля и результат сам.
 * Новый калькулятор: создать файл по образцу (например, area-rectangle.ts)
 * и добавить одну строку в registry.ts.
 */

import type { CalcStep } from './formula';

export type TopicId = 'mechanics' | 'units' | 'geometry' | 'slopes';

export const TOPICS: { id: TopicId; name: string }[] = [
  { id: 'mechanics', name: 'Сопромат' },
  { id: 'units', name: 'Единицы измерения' },
  { id: 'geometry', name: 'Площади и объёмы' },
  { id: 'slopes', name: 'Уклоны' },
];

/** Какие значения числа допустимы. */
export type NumberRange = 'positive' | 'nonNegative' | 'any';

export interface NumberField {
  kind: 'number';
  key: string;
  label: string;
  unit?: string;
  /** По умолчанию 'positive' (> 0). */
  range?: NumberRange;
  /** Только целые числа (например, количество). */
  integer?: boolean;
  /** Подсказка под полем. */
  hint?: string;
  /** Начальное значение в поле (строкой, как вводит пользователь). Пусто — поле пустое. */
  initial?: string;
  /**
   * Распознавание по фото: в каких единицах число может стоять на фото
   * и множитель к единице поля (см. photo-units.ts). Нет — поле с фото не заполняется.
   */
  photoUnits?: { unit: string; factor: number }[];
  /** Единица, если на фото число без единицы (например, «шт» для количества). */
  photoDefaultUnit?: string;
}

export interface ChoiceField {
  kind: 'choice';
  key: string;
  label: string;
  options: { value: string; label: string }[];
  initial: string;
}

export type FieldDef = NumberField | ChoiceField;

export interface OutputDef {
  key: string;
  label: string;
  unit?: string;
  /** Сколько знаков после запятой показывать (лишние нули убираются). По умолчанию 3. */
  digits?: number;
}

/** Значения полей после проверки: числа — числами, выбор — строкой. */
export type CalcInput = Record<string, number | string>;

export interface CalculatorDef {
  id: string;
  title: string;
  topic: TopicId;
  /** Одна строка для карточки в каталоге. */
  description: string;
  /** Формула или пояснение на экране расчёта. */
  formula?: string;
  fields: FieldDef[];
  outputs: OutputDef[];
  /**
   * Расчёт. Получает проверенные значения полей, возвращает значения по ключам outputs.
   * Для недопустимой комбинации (например, уклон 90°) — throw new Error('понятный текст').
   */
  compute: (input: CalcInput) => Record<string, number>;
  /**
   * Ход расчёта: шаги с формулой в общем виде, с подставленными числами и итогом.
   * Получает проверенный ввод и результат compute. Каждый результат (outputs) должен
   * быть итогом какого-то шага (outputKey) — это проверяет тест.
   */
  steps: (input: CalcInput, values: Record<string, number>) => CalcStep[];
  /** Пометки под результатом. */
  notes?: string[];
  /**
   * Пример, который можно проверить на калькуляторе. Тест прогоняет примеры
   * всех калькуляторов из registry.ts: без примера калькулятор не добавить.
   */
  example: { input: Record<string, string>; expected: Record<string, number> };
}
