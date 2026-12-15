/**
 * «Главная» → «Неделя»: полоска дней Пн–Сб (Вс — если в воскресенье есть пары) и точки по числу пар.
 * Чистые функции без React — их проверяют тесты (day-strip.test.ts).
 * День недели: 0 — понедельник … 6 — воскресенье (как в schedule/lessons.ts).
 */

import { weekdayIndex, type IsoDate } from './dates';
import { lessonsForDay, type Lesson } from './lessons';
import type { Parity } from './week';

/** Больше точек не рисуем: дальше подпись «4+». */
export const MAX_DOTS = 4;

/** День, выбранный при открытии: сегодняшний; в воскресенье — понедельник. */
export function defaultWeekday(today: IsoDate): number {
  const day = weekdayIndex(today);
  return day === 6 ? 0 : day;
}

/** Число пар по дням недели (0 — пн … 6 — вс) на неделе с данной чётностью: пары другой недели не считаются. */
export function lessonCountsByDay(lessons: readonly Lesson[], parity: Parity): number[] {
  return Array.from({ length: 7 }, (_, weekday) => lessonsForDay(lessons, weekday, parity).length);
}

/** Дни в полоске: Пн–Сб всегда, Вс — только если в воскресенье есть пары. */
export function stripWeekdays(counts: readonly number[]): number[] {
  return (counts[6] ?? 0) > 0 ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5];
}

/** Под буквой дня: n точек (до 4), больше 4 — подпись «4+»; нет пар — ничего. */
export function dayDots(count: number): { dots: number; label: string | null } {
  if (count <= 0) return { dots: 0, label: null };
  if (count > MAX_DOTS) return { dots: 0, label: `${MAX_DOTS}+` };
  return { dots: count, label: null };
}

/** Свайп по списку пар: соседний день в полоске (−1 — назад, +1 — вперёд); у края — тот же день. */
export function neighbourWeekday(days: readonly number[], current: number, step: -1 | 1): number {
  const i = days.indexOf(current);
  if (i === -1) return days[0] ?? 0;
  const next = days[i + step];
  return next === undefined ? current : next;
}

/** Выбранный день пропал из полоски (воскресенье без пар) — понедельник. */
export function keepVisible(days: readonly number[], current: number): number {
  return days.includes(current) ? current : (days[0] ?? 0);
}

/**
 * Подпись строки переключения недель: «Текущая / Следующая / Прошлая неделя · даты», дальше — только даты.
 * offset: 0 — текущая неделя, +1 — следующая, −1 — прошлая.
 */
export function weekLineLabel(offset: number, rangeLabel: string): string {
  if (offset === 0) return `Текущая неделя · ${rangeLabel}`;
  if (offset === 1) return `Следующая неделя · ${rangeLabel}`;
  if (offset === -1) return `Прошлая неделя · ${rangeLabel}`;
  return rangeLabel;
}

/** День, выбранный после перехода на неделю: на текущей — сегодняшний (в воскресенье — пн), на других — понедельник. */
export function weekdayForWeek(offset: number, today: IsoDate): number {
  return offset === 0 ? defaultWeekday(today) : 0;
}
