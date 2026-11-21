/**
 * Календарные даты без времени: строка 'ГГГГ-ММ-ДД' (например '2026-11-16').
 * Считаем по UTC, чтобы переходы на летнее время и часовой пояс не сдвигали дни.
 */

export type IsoDate = string;

const DAY_MS = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromDayNumber(toDayNumber(value)) === value;
}

/** Номер дня от 01.01.1970 — удобно вычитать и прибавлять дни. */
function toDayNumber(iso: IsoDate): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

function fromDayNumber(n: number): IsoDate {
  const dt = new Date(n * DAY_MS);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  return fromDayNumber(toDayNumber(iso) + days);
}

/** Разница в днях: b − a. */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return toDayNumber(b) - toDayNumber(a);
}

/** День недели: 0 — понедельник … 6 — воскресенье. */
export function weekdayIndex(iso: IsoDate): number {
  return (new Date(toDayNumber(iso) * DAY_MS).getUTCDay() + 6) % 7;
}

/** Понедельник той недели, в которую попадает дата. */
export function mondayOf(iso: IsoDate): IsoDate {
  return addDays(iso, -weekdayIndex(iso));
}

/** Сегодняшняя дата по часам телефона. */
export function todayIso(now: Date = new Date()): IsoDate {
  return dateToIso(now);
}

/** Дата из выбора даты (объект Date) → 'ГГГГ-ММ-ДД' по местному времени. */
export function dateToIso(d: Date): IsoDate {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 'ГГГГ-ММ-ДД' → объект Date (полдень местного времени) для выбора даты. */
export function isoToDate(iso: IsoDate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

/** '2026-11-16' → '16.11.2026'. */
export function formatDate(iso: IsoDate): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/** '2026-11-16' → '16.11'. */
export function formatDayMonth(iso: IsoDate): string {
  const [, m, d] = iso.split('-');
  return `${d}.${m}`;
}

export const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const;
export const WEEKDAY_FULL = [
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
  'Воскресенье',
] as const;
