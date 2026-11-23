import { describe, expect, it } from 'vitest';
import type { Lesson } from '../schedule/lessons';
import {
  groupDeadlines,
  parseDeadlines,
  parseTodos,
  serializeList,
  todosForDate,
  validateDeadline,
  type Deadline,
  type Todo,
} from './tasks';
import {
  daysLeftLabel,
  formatDayMonthLong,
  lessonStatuses,
  minutesOfDay,
  minutesUntilLabel,
  plural,
} from './today';

function lesson(startMin: number, endMin: number): Lesson {
  return {
    id: `${startMin}`,
    weekday: 0,
    startMin,
    endMin,
    subject: 'Предмет',
    room: '',
    teacher: '',
    type: 'lecture',
    repeat: 'every',
  };
}

// Пары дня: 08:30–09:50, 10:00–11:20, 11:30–12:50
const DAY = [lesson(510, 590), lesson(600, 680), lesson(690, 770)];

describe('текущая и ближайшая пара', () => {
  it('до первой пары (07:00): первая — ближайшая', () => {
    expect(lessonStatuses(DAY, 420)).toEqual(['next', 'later', 'later']);
  });

  it('во время второй пары (10:30): она текущая, ближайшую не выделяем', () => {
    expect(lessonStatuses(DAY, 630)).toEqual(['past', 'current', 'later']);
  });

  it('в перерыве (09:55): первая прошла, вторая — ближайшая', () => {
    expect(lessonStatuses(DAY, 595)).toEqual(['past', 'next', 'later']);
  });

  it('ровно в момент начала пара уже идёт, ровно в момент конца — уже прошла', () => {
    expect(lessonStatuses(DAY, 600)[1]).toBe('current');
    expect(lessonStatuses(DAY, 590)[0]).toBe('past');
  });

  it('после всех пар (14:00): все прошли', () => {
    expect(lessonStatuses(DAY, 840)).toEqual(['past', 'past', 'past']);
  });

  it('пар нет — пустой список', () => {
    expect(lessonStatuses([], 600)).toEqual([]);
  });

  it('минуты от полуночи', () => {
    expect(minutesOfDay(new Date(2026, 10, 21, 14, 5))).toBe(845);
  });
});

describe('подписи', () => {
  it('склонение', () => {
    expect([1, 2, 5, 11, 12, 21, 22, 25, 111].map((n) => plural(n, 'день', 'дня', 'дней'))).toEqual([
      'день',
      'дня',
      'дней',
      'дней',
      'дней',
      'день',
      'дня',
      'дней',
      'дней',
    ]);
  });

  it('до срока', () => {
    expect(daysLeftLabel(0)).toBe('сегодня');
    expect(daysLeftLabel(1)).toBe('завтра');
    expect(daysLeftLabel(3)).toBe('через 3 дня');
    expect(daysLeftLabel(5)).toBe('через 5 дней');
    expect(daysLeftLabel(-1)).toBe('просрочено на 1 день');
    expect(daysLeftLabel(-2)).toBe('просрочено на 2 дня');
  });

  it('до пары', () => {
    expect(minutesUntilLabel(25)).toBe('через 25 мин');
    expect(minutesUntilLabel(60)).toBe('через 1 ч');
    expect(minutesUntilLabel(70)).toBe('через 1 ч 10 мин');
  });

  it('дата словами', () => {
    expect(formatDayMonthLong('2026-11-21')).toBe('21 ноября');
    expect(formatDayMonthLong('2027-01-04')).toBe('4 января');
  });
});

describe('дела на день', () => {
  const todos: Todo[] = [
    { id: '1', title: 'Купить ватман', date: '2026-11-21', done: true },
    { id: '2', title: 'Распечатать чертёж', date: '2026-11-21', done: false },
    { id: '3', title: 'Завтрашнее', date: '2026-11-22', done: false },
    { id: '4', title: 'Позвонить старосте', date: '2026-11-21', done: false },
  ];

  it('только дела этого дня, невыполненные сверху', () => {
    expect(todosForDate(todos, '2026-11-21').map((t) => t.id)).toEqual(['2', '4', '1']);
  });

  it('хранение: читаются обратно, повреждённые пропускаются', () => {
    expect(parseTodos(serializeList(todos))).toEqual(todos);
    const broken = JSON.stringify({ version: 1, items: [todos[0], { id: 'x', title: 1 }] });
    expect(parseTodos(broken)).toEqual([todos[0]]);
    expect(parseTodos(null)).toEqual([]);
    expect(parseTodos('мусор')).toEqual([]);
  });
});

describe('дедлайны', () => {
  const TODAY = '2026-11-21';
  const d = (id: string, date: string, done = false): Deadline => ({
    id,
    title: id,
    subject: 'Предмет',
    date,
    done,
  });

  const list = [
    d('через неделю', '2026-11-28'),
    d('вчера', '2026-11-20'),
    d('сегодня', '2026-11-21'),
    d('давно', '2026-11-10'),
    d('завтра', '2026-11-22'),
    d('сдан', '2026-11-15', true),
  ];

  it('просроченные: срок прошёл и не сдано, самые старые сверху', () => {
    expect(groupDeadlines(list, TODAY).overdue.map((x) => x.id)).toEqual(['давно', 'вчера']);
  });

  it('ближайшие: сегодня и позже, по сроку', () => {
    expect(groupDeadlines(list, TODAY).upcoming.map((x) => x.id)).toEqual([
      'сегодня',
      'завтра',
      'через неделю',
    ]);
  });

  it('сданные — отдельно, даже если срок прошёл', () => {
    const groups = groupDeadlines(list, TODAY);
    expect(groups.done.map((x) => x.id)).toEqual(['сдан']);
    expect(groups.overdue.some((x) => x.id === 'сдан')).toBe(false);
  });

  it('проверка формы: название обязательно', () => {
    expect(validateDeadline({ title: ' ', subject: '', date: TODAY }).title).toBe('Укажите название');
    expect(validateDeadline({ title: 'Курсовой', subject: '', date: TODAY })).toEqual({});
  });

  it('хранение: читаются обратно, повреждённые пропускаются', () => {
    expect(parseDeadlines(serializeList(list))).toEqual(list);
    const broken = JSON.stringify({ version: 1, items: [list[0], { ...list[1], date: '21.11.2026' }] });
    expect(parseDeadlines(broken)).toEqual([list[0]]);
  });
});

describe('приветствие', () => {
  it('утро, день, вечер, ночь — по часу', async () => {
    const { greetingFor } = await import('./today');
    expect([5, 11, 12, 17, 18, 22, 23, 0, 4].map(greetingFor)).toEqual([
      'Доброе утро',
      'Доброе утро',
      'Добрый день',
      'Добрый день',
      'Добрый вечер',
      'Добрый вечер',
      'Доброй ночи',
      'Доброй ночи',
      'Доброй ночи',
    ]);
  });
});
