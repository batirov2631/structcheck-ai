/**
 * Распознанное по фото → значения полей формы.
 *  - число переводится в единицу поля (6000 мм → 6 м, 1 тс/м → 9,80665 кН/м);
 *  - низкая уверенность или непонятная единица — поле не заполняем («введите вручную»);
 *  - значения на фото нет — поле не трогаем.
 * Считает потом не ИИ, а код — по кнопке «Рассчитать».
 * Чистые функции — их проверяют тесты.
 */

import type { CalculatorDef, NumberField } from '../calculators/types';

export interface ExtractedField {
  value: number | null;
  unit: string | null;
  confidence: 'high' | 'medium' | 'low';
}

/** filled — подставлено «распознано по фото — проверьте»; unsure — «не удалось уверенно распознать». */
export type PhotoStatus = 'filled' | 'unsure';

/** Поля расчёта, которые можно заполнить по фото. */
export function photoFields(def: CalculatorDef): NumberField[] {
  return def.fields.filter((f): f is NumberField => f.kind === 'number' && (f.photoUnits?.length ?? 0) > 0);
}

export function supportsPhoto(def: CalculatorDef): boolean {
  return photoFields(def).length > 0;
}

/** Описание полей для сервера: ключ, подпись, допустимые единицы. */
export function photoRequestFields(def: CalculatorDef) {
  return photoFields(def).map((f) => ({
    key: f.key,
    label: f.label,
    units: f.photoUnits!.map((u) => u.unit),
  }));
}

/** Число для поля ввода: без лишних знаков после запятой и «хвостов» вроде 0,30000000000000004. */
export function toInputString(x: number): string {
  const rounded = Number(x.toPrecision(12));
  return String(rounded).replace('.', ',');
}

export interface ApplyResult {
  /** Новые значения полей (только те, что удалось распознать). */
  values: Record<string, string>;
  /** Пометки у полей. */
  status: Record<string, PhotoStatus>;
  /** Сколько полей заполнено. */
  filledCount: number;
}

export function applyExtraction(def: CalculatorDef, fields: Record<string, ExtractedField | undefined>): ApplyResult {
  const values: Record<string, string> = {};
  const status: Record<string, PhotoStatus> = {};

  for (const field of photoFields(def)) {
    const e = fields[field.key];
    if (!e || e.value === null) continue; // на фото этого нет — поле не трогаем

    if (e.confidence === 'low') {
      status[field.key] = 'unsure';
      continue;
    }
    const unitName = e.unit ?? field.photoDefaultUnit ?? null;
    const unit = field.photoUnits!.find((u) => u.unit === unitName);
    if (!unit) {
      status[field.key] = 'unsure';
      continue;
    }
    values[field.key] = toInputString(e.value * unit.factor);
    status[field.key] = 'filled';
  }

  return { values, status, filledCount: Object.keys(values).length };
}
