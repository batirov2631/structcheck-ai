import { describe, expect, it } from 'vitest';

import {
  dayDots,
  defaultWeekday,
  keepVisible,
  lessonCountsByDay,
  neighbourWeekday,
  stripWeekdays,
  weekdayForWeek,
  weekLineLabel,
} from './day-strip';
import type { Lesson, WeekRepeat } from './lessons';

let seq = 0;
function lesson(weekday: number, repeat: WeekRepeat = 'every', startMin = 510): Lesson {
  seq += 1;
  return { id: `l${seq}`, weekday, startMin, endMin: startMin + 80, subject: `Пара ${seq}`, room: '', teacher: '', type: 'lecture', repeat };
}

describe('день по умолчанию', () => {
  it('будни и суббота — сегодняшний день', () => {
    // 14.12.2026 — понедельник … 19.12.2026 — суббота.
    expect(defaultWeekday('2026-12-14')).toBe(0);
    expect(defaultWeekday('2026-12-16')).toBe(2);
    expect(defaultWeekday('2026-12-18')).toBe(4);
    expect(defaultWeekday('2026-12-19')).toBe(5);
  });

  it('воскресенье — понедельник', () => {
    expect(defaultWeekday('2026-12-20')).toBe(0);
  });
});

describe('точки под днями', () => {
  it('по числу пар до 4; больше — «4+»; нет пар — ничего', () => {
    expect(dayDots(0)).toEqual({ dots: 0, label: null });
    expect(dayDots(1)).toEqual({ dots: 1, label: null });
    expect(dayDots(4)).toEqual({ dots: 4, label: null });
    expect(dayDots(5)).toEqual({ dots: 0, label: '4+' });
    expect(dayDots(9)).toEqual({ dots: 0, label: '4+' });
  });

  it('подсчёт пар по дням', () => {
    const lessons = [lesson(0), lesson(0, 'every', 600), lesson(2), lesson(5)];
    expect(lessonCountsByDay(lessons, 'odd')).toEqual([2, 0, 1, 0, 0, 1, 0]);
  });
});

describe('чётная / нечётная неделя', () => {
  const lessons = [lesson(0, 'every'), lesson(0, 'even', 600), lesson(0, 'odd', 690), lesson(1, 'even')];

  it('на чётной неделе — «каждую» и «чётные», нечётных нет', () => {
    expect(lessonCountsByDay(lessons, 'even').slice(0, 2)).toEqual([2, 1]);
  });

  it('на нечётной неделе — «каждую» и «нечётные», чётных нет', () => {
    expect(lessonCountsByDay(lessons, 'odd').slice(0, 2)).toEqual([2, 0]);
  });

  it('воскресенье в полоске, только если в воскресенье есть пары на этой неделе', () => {
    expect(stripWeekdays(lessonCountsByDay(lessons, 'odd'))).toEqual([0, 1, 2, 3, 4, 5]);
    const withSunday = [...lessons, lesson(6, 'even')];
    expect(stripWeekdays(lessonCountsByDay(withSunday, 'even'))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(stripWeekdays(lessonCountsByDay(withSunday, 'odd'))).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('свайп и выбранный день', () => {
  const days = [0, 1, 2, 3, 4, 5];

  it('влево — следующий день, вправо — предыдущий; у края остаёмся', () => {
    expect(neighbourWeekday(days, 2, 1)).toBe(3);
    expect(neighbourWeekday(days, 2, -1)).toBe(1);
    expect(neighbourWeekday(days, 0, -1)).toBe(0);
    expect(neighbourWeekday(days, 5, 1)).toBe(5);
    expect(neighbourWeekday([...days, 6], 5, 1)).toBe(6);
  });

  it('воскресенье пропало из полоски — понедельник', () => {
    expect(keepVisible(days, 6)).toBe(0);
    expect(keepVisible(days, 3)).toBe(3);
  });
});

describe('строка переключения недель', () => {
  it('текущая, следующая и прошлая — со словами; остальные — только даты', () => {
    expect(weekLineLabel(0, '14–20 декабря')).toBe('Текущая неделя · 14–20 декабря');
    expect(weekLineLabel(1, '21–27 декабря')).toBe('Следующая неделя · 21–27 декабря');
    expect(weekLineLabel(-1, '7–13 декабря')).toBe('Прошлая неделя · 7–13 декабря');
    expect(weekLineLabel(2, '28 декабря – 3 января')).toBe('28 декабря – 3 января');
    expect(weekLineLabel(-3, '23–29 ноября')).toBe('23–29 ноября');
  });

  it('после перехода: на текущей неделе — сегодняшний день, на других — понедельник', () => {
    expect(weekdayForWeek(0, '2026-12-16')).toBe(2);
    expect(weekdayForWeek(0, '2026-12-20')).toBe(0);
    expect(weekdayForWeek(1, '2026-12-16')).toBe(0);
    expect(weekdayForWeek(-1, '2026-12-16')).toBe(0);
    expect(weekdayForWeek(5, '2026-12-18')).toBe(0);
  });
});
