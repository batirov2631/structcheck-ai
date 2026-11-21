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
  /** «Неделя № 12 (16.11.2026 — 22.11.2026)» — как на портале вуза. */
  title: string;
  /** Крупно на плашке: «Неделя 12 · чётная» или «До начала семестра». */
  headline: string;
  /** Мелко под ним: «16–22 ноября», «30 ноября – 6 декабря». */
  rangeLabel: string;
}

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

/** Диапазон дат словами: в одном месяце — «16–22 ноября», иначе — «30 ноября – 6 декабря». */
export function formatWeekRange(monday: IsoDate, sunday: IsoDate): string {
  const [, m1, d1] = monday.split('-').map(Number);
  const [, m2, d2] = sunday.split('-').map(Number);
  if (m1 === m2) return `${d1}–${d2} ${MONTHS_GENITIVE[m2 - 1]}`;
  return `${d1} ${MONTHS_GENITIVE[m1 - 1]} – ${d2} ${MONTHS_GENITIVE[m2 - 1]}`;
}

/** Всё о неделе, в которую попадает дата. */
export function weekInfo(semesterStart: IsoDate, date: IsoDate, paritySwapped: boolean): WeekInfo {
  const monday = mondayOf(date);
  const sunday = addDays(monday, 6);
  const number = weekNumber(semesterStart, monday);
  const range = `(${formatDate(monday)} — ${formatDate(sunday)})`;
  const title = number >= 1 ? `Неделя № ${number} ${range}` : `До начала семестра ${range}`;
  const parity = weekParity(number, paritySwapped);
  const headline = number >= 1 ? `Неделя ${number} · ${PARITY_LABELS[parity]}` : 'До начала семестра';
  return { number, monday, sunday, parity, title, headline, rangeLabel: formatWeekRange(monday, sunday) };
}
