/**
 * Логика вкладки «Сегодня»: текущая и ближайшая пара, подписи «через N дней».
 * Чистые функции без React — их проверяют тесты. Время «сейчас» передаётся
 * параметром, поэтому тесты не зависят от реальных часов.
 */

import type { Lesson } from '../schedule/lessons';

/** Минуты от полуночи по часам телефона: 14:05 → 845. */
export function minutesOfDay(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

export type LessonStatus = 'past' | 'current' | 'next' | 'later';

/**
 * Статус каждой пары дня в момент nowMin.
 * current — идёт сейчас (начало ≤ сейчас < конец). next — ближайшая из ещё не начавшихся,
 * если сейчас ничего не идёт. Пары должны быть отсортированы по началу.
 */
export function lessonStatuses(dayLessons: readonly Lesson[], nowMin: number): LessonStatus[] {
  const statuses: LessonStatus[] = dayLessons.map((l) => {
    if (l.endMin <= nowMin) return 'past';
    if (l.startMin <= nowMin) return 'current';
    return 'later';
  });
  if (!statuses.includes('current')) {
    const firstLater = statuses.indexOf('later');
    if (firstLater !== -1) statuses[firstLater] = 'next';
  }
  return statuses;
}

/** Русское склонение: 1 день, 2 дня, 5 дней, 11 дней, 21 день. */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** «через 25 мин», «через 1 ч 10 мин». */
export function minutesUntilLabel(minutes: number): string {
  if (minutes < 60) return `через ${minutes} мин`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `через ${h} ч` : `через ${h} ч ${m} мин`;
}

/** Подпись срока по числу дней до него: «сегодня», «завтра», «через 3 дня», «просрочено на 2 дня». */
export function daysLeftLabel(daysLeft: number): string {
  if (daysLeft === 0) return 'сегодня';
  if (daysLeft === 1) return 'завтра';
  if (daysLeft > 1) return `через ${daysLeft} ${plural(daysLeft, 'день', 'дня', 'дней')}`;
  const late = -daysLeft;
  return `просрочено на ${late} ${plural(late, 'день', 'дня', 'дней')}`;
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

/** '2026-11-21' → '21 ноября'. */
export function formatDayMonthLong(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_GENITIVE[m - 1]}`;
}

/** Приветствие по времени суток: 5–11 утро, 12–17 день, 18–22 вечер, иначе ночь. */
export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}
