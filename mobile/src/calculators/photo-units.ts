/**
 * Единицы, в которых число может стоять на фото, и множитель к единице поля формы.
 * Пример: пролёт на эскизе «6000 мм» → 6000 × 0,001 = 6 (поле в метрах).
 * Перевод силы — через g = 9,80665 (определение кгс), как в переводчиках единиц.
 */

import { STANDARD_GRAVITY } from './engine';

export interface PhotoUnit {
  /** Единица как её пишут (она же уходит в Gemini как допустимая). */
  unit: string;
  /** Сколько единиц поля в одной такой единице. */
  factor: number;
}

/** Длина → м. */
export const LENGTH_TO_M: PhotoUnit[] = [
  { unit: 'м', factor: 1 },
  { unit: 'см', factor: 0.01 },
  { unit: 'мм', factor: 0.001 },
];

/** Погонная нагрузка → кН/м. */
export const LINE_LOAD_TO_KN_PER_M: PhotoUnit[] = [
  { unit: 'кН/м', factor: 1 },
  { unit: 'Н/м', factor: 0.001 },
  { unit: 'кгс/м', factor: STANDARD_GRAVITY / 1000 },
  { unit: 'тс/м', factor: STANDARD_GRAVITY },
];

/** Модуль упругости → МПа. */
export const MODULUS_TO_MPA: PhotoUnit[] = [
  { unit: 'МПа', factor: 1 },
  { unit: 'Н/мм²', factor: 1 },
  { unit: 'ГПа', factor: 1000 },
  { unit: 'кгс/см²', factor: STANDARD_GRAVITY / 100 },
  { unit: 'кПа', factor: 0.001 },
];

/** Момент инерции → см⁴. */
export const INERTIA_TO_CM4: PhotoUnit[] = [
  { unit: 'см⁴', factor: 1 },
  { unit: 'мм⁴', factor: 1e-4 },
  { unit: 'м⁴', factor: 1e8 },
];

/** Количество (штуки). */
export const COUNT: PhotoUnit[] = [{ unit: 'шт', factor: 1 }];
