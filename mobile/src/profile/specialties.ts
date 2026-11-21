/**
 * Список специальностей для экрана выбора.
 *
 * Как добавить полное название: впишите его в поле fullName вместо null, например
 *   { id: 'rpzs', shortName: 'РПЗС', fullName: 'Полное название как в КазГАСА' },
 * Оно появится на экране выбора под сокращением.
 *
 * Поле id не меняйте: по нему выбор хранится на телефоне, и он совпадает
 * с кодами специальностей в norms-catalog.json (meta.specialtyCodes).
 */

export interface Specialty {
  /** Постоянный код латиницей. Хранится в памяти телефона. */
  id: string;
  /** Сокращение, которое видно на экране. */
  shortName: string;
  /** Полное название. null — пока не вписано. */
  fullName: string | null;
}

export const SPECIALTIES = [
  { id: 'tgv', shortName: 'ТГВ', fullName: null },
  { id: 'tpgs', shortName: 'ТПГС', fullName: null },
  { id: 'rpzs', shortName: 'РПЗС', fullName: null },
  { id: 'arch', shortName: 'Архитектура', fullName: null },
  { id: 'design', shortName: 'Дизайн', fullName: null },
  { id: 'geo', shortName: 'Геодезия', fullName: null },
  { id: 'other', shortName: 'Другое', fullName: null },
] as const satisfies readonly Specialty[];

export type SpecialtyId = (typeof SPECIALTIES)[number]['id'];

export function isSpecialtyId(value: unknown): value is SpecialtyId {
  return SPECIALTIES.some((s) => s.id === value);
}

export function getSpecialty(id: SpecialtyId): Specialty {
  // id уже проверен типом, поэтому запись всегда найдётся.
  return SPECIALTIES.find((s) => s.id === id)!;
}
