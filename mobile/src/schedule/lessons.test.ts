import { describe, expect, it } from 'vitest';
import {
  formatTime,
  hasErrors,
  lessonsForDay,
  normalizeDraft,
  occursInWeek,
  parseLessons,
  serializeLessons,
  validateLesson,
  type Lesson,
  type LessonDraft,
} from './lessons';

const draft: LessonDraft = {
  weekday: 0,
  startMin: 8 * 60 + 30,
  endMin: 9 * 60 + 50,
  subject: 'Металлические конструкции',
  room: '301',
  teacher: 'Иванов И. И.',
  type: 'lecture',
  repeat: 'every',
};

function lesson(over: Partial<Lesson>): Lesson {
  return { id: Math.random().toString(36), ...draft, ...over };
}

describe('время', () => {
  it('минуты → ЧЧ:ММ', () => {
    expect(formatTime(510)).toBe('08:30');
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(23 * 60 + 59)).toBe('23:59');
  });
});

describe('проверка формы пары', () => {
  it('правильная пара — без ошибок', () => {
    expect(hasErrors(validateLesson(draft))).toBe(false);
  });

  it('пустой предмет', () => {
    expect(validateLesson({ ...draft, subject: '   ' }).subject).toBe('Укажите предмет');
  });

  it('конец раньше начала или равен ему', () => {
    expect(validateLesson({ ...draft, endMin: draft.startMin }).time).toBeDefined();
    expect(validateLesson({ ...draft, endMin: draft.startMin - 10 }).time).toBeDefined();
  });

  it('пробелы по краям убираются', () => {
    expect(normalizeDraft({ ...draft, subject: '  Сопромат ', room: ' 12 ' })).toMatchObject({
      subject: 'Сопромат',
      room: '12',
    });
  });
});

describe('пары на неделе', () => {
  it('«каждую неделю» идёт всегда', () => {
    expect(occursInWeek({ repeat: 'every' }, 'odd')).toBe(true);
    expect(occursInWeek({ repeat: 'every' }, 'even')).toBe(true);
  });

  it('«только чётные» — только на чётной, «только нечётные» — только на нечётной', () => {
    expect(occursInWeek({ repeat: 'even' }, 'even')).toBe(true);
    expect(occursInWeek({ repeat: 'even' }, 'odd')).toBe(false);
    expect(occursInWeek({ repeat: 'odd' }, 'odd')).toBe(true);
    expect(occursInWeek({ repeat: 'odd' }, 'even')).toBe(false);
  });

  it('пары дня: только этот день, нужная чётность, по времени', () => {
    const late = lesson({ subject: 'Поздняя', startMin: 600, endMin: 680 });
    const early = lesson({ subject: 'Ранняя', startMin: 510, endMin: 590 });
    const evenOnly = lesson({ subject: 'Чётная', repeat: 'even', startMin: 700, endMin: 780 });
    const tuesday = lesson({ subject: 'Вторник', weekday: 1 });

    const all = [late, evenOnly, tuesday, early];

    expect(lessonsForDay(all, 0, 'odd').map((l) => l.subject)).toEqual(['Ранняя', 'Поздняя']);
    expect(lessonsForDay(all, 0, 'even').map((l) => l.subject)).toEqual([
      'Ранняя',
      'Поздняя',
      'Чётная',
    ]);
    expect(lessonsForDay(all, 1, 'odd').map((l) => l.subject)).toEqual(['Вторник']);
    expect(lessonsForDay(all, 6, 'odd')).toEqual([]);
  });
});

describe('хранение расписания', () => {
  it('сохранённые пары читаются обратно', () => {
    const list = [lesson({ id: 'a' }), lesson({ id: 'b', repeat: 'odd', type: 'lab' })];
    expect(parseLessons(serializeLessons(list))).toEqual(list);
  });

  it('нет данных или мусор → пустое расписание', () => {
    expect(parseLessons(null)).toEqual([]);
    expect(parseLessons('мусор')).toEqual([]);
    expect(parseLessons('{"version":99,"lessons":[]}')).toEqual([]);
  });

  it('повреждённая пара пропускается, остальные остаются', () => {
    const good = lesson({ id: 'good' });
    const raw = JSON.stringify({
      version: 1,
      lessons: [good, { ...good, id: 'bad', weekday: 9 }, { ...good, id: 'bad2', type: 'семинар' }],
    });
    expect(parseLessons(raw).map((l) => l.id)).toEqual(['good']);
  });
});
