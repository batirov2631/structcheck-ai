/**
 * Номер учебной недели и её чётность — как на портале вуза.
 * Неделя № 1 — неделя (пн–вс), в которую попадает дата начала семестра.
 * Нечётный номер — нечётная неделя, чётный — чётная. Переключатель
 * «Поменять чётность» меняет их местами без смены даты.
 */

import { addDays, daysBetween, formatDate, mondayOf, type IsoDate } from './dates';

export type Parity = 'odd' | 'even';

export const PARITY_LABELS: Record<Parity, string> = {
  odd: 'нечётная',
  even: 'чётная',
};

/** Номер недели для даты. До начала семестра получается 0 или меньше. */
export function weekNumber(semesterStart: IsoDate, date: IsoDate): number {
  return daysBetween(mondayOf(semesterStart), mondayOf(date)) / 7 + 1;
}

export function weekParity(number: number, paritySwapped: boolean): Parity {
  const isOdd = Math.abs(number) % 2 === 1;
  const parity: Parity = isOdd ? 'odd' : 'even';
  if (!paritySwapped) return parity;
  return parity === 'odd' ? 'even' : 'odd';
}

export interface WeekInfo {
  number: number;
  monday: IsoDate;
  sunday: IsoDate;
  parity: Parity;
  /** «Неделя № 12 (16.11.2026 — 22.11.2026)». */
  title: string;
}

/** Всё о неделе, в которую попадает дата. */
export function weekInfo(semesterStart: IsoDate, date: IsoDate, paritySwapped: boolean): WeekInfo {
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  const number = weekNumber(semesterStart, monday);
  const range = `(${formatDate(monday)} — ${formatDate(sunday)})`;
  const title = number >= 1 ? `Неделя № ${number} ${range}` : `До начала семестра ${range}`;
  return { number, monday, sunday, parity: weekParity(number, paritySwapped), title };
}
