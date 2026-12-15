import { describe, expect, it } from 'vitest';

import {
  buildSubjectList,
  filterSubjects,
  findSubject,
  matchExistingSubject,
  nearlySameSubject,
  pluralRu,
  removeSubject,
  renameSubject,
  sameSubject,
  subjectUsage,
} from './subjects';

describe('одинаковые предметы: регистр, пробелы, ё/е', () => {
  it('склеиваются в один пункт', () => {
    expect(sameSubject('Строительные материалы', 'Строительные  Материалы ')).toBe(true);
    expect(sameSubject('Тёплогазоснабжение', 'Теплогазоснабжение')).toBe(true);
    const list = buildSubjectList(['Строительные материалы', 'Строительные Материалы', 'строительные материалы']);
    expect(list).toHaveLength(1);
    expect(list[0].count).toBe(3);
  });
});

describe('почти одинаковые', () => {
  it('1–2 буквы или пропущенное «и» / «в» — один предмет', () => {
    expect(nearlySameSubject('Инженерная и компьютерная графика', 'Инженерная компьютерная графика')).toBe(true);
    expect(nearlySameSubject('Металлические конструкции', 'Металлические конструкций')).toBe(true);
    expect(nearlySameSubject('Строительная механика', 'Строительная механикa')).toBe(true);
  });

  it('разные предметы не склеиваются', () => {
    expect(nearlySameSubject('Физика', 'Химия')).toBe(false);
    expect(nearlySameSubject('Механика 1', 'Механика 2')).toBe(false);
    expect(nearlySameSubject('Архитектура I', 'Архитектура II')).toBe(false);
    expect(nearlySameSubject('Экономика', 'Экономика строительства')).toBe(false);
    expect(nearlySameSubject('Право', 'Право ')).toBe(true);
  });

  it('в списке — одним пунктом, название — самое частое написание; по алфавиту', () => {
    const list = buildSubjectList([
      'Инженерная и компьютерная графика',
      'Инженерная компьютерная графика',
      'Инженерная компьютерная графика',
      'Металлические конструкции',
      'Металлические конструкций',
      'Металлические конструкции',
      'Физика',
    ]);
    expect(list.map((e) => e.name)).toEqual(['Инженерная компьютерная графика', 'Металлические конструкции', 'Физика']);
    expect(list[0].variants).toEqual(['Инженерная и компьютерная графика', 'Инженерная компьютерная графика']);
    expect(list[1].count).toBe(3);
  });

  it('пустые названия не попадают в список; поиск по части без учёта регистра и ё', () => {
    const list = buildSubjectList(['', '  ', 'Тёплоснабжение', 'Физика']);
    expect(list.map((e) => e.name)).toEqual(['Тёплоснабжение', 'Физика']);
    expect(filterSubjects(list, 'теплО').map((e) => e.name)).toEqual(['Тёплоснабжение']);
    expect(filterSubjects(list, '')).toHaveLength(2);
  });

  it('пункт по названию: точное и почти такое же', () => {
    const list = buildSubjectList(['Металлические конструкции', 'Физика']);
    expect(findSubject(list, 'металлические конструкции')?.name).toBe('Металлические конструкции');
    expect(findSubject(list, 'Металлические конструкций')?.name).toBe('Металлические конструкции');
    expect(findSubject(list, 'Химия')).toBeNull();
    expect(findSubject(list, '')).toBeNull();
  });
});

describe('импорт расписания: подставляется существующее название', () => {
  const list = buildSubjectList(['Инженерная компьютерная графика', 'Строительные материалы', 'Механика 1']);
  it('почти совпадает — существующее; новое — как есть', () => {
    expect(matchExistingSubject('Инженерная и компьютерная графика', list)).toBe('Инженерная компьютерная графика');
    expect(matchExistingSubject('строительные Материалы', list)).toBe('Строительные материалы');
    expect(matchExistingSubject('Механика 2', list)).toBe('Механика 2');
    expect(matchExistingSubject('  Геодезия ', list)).toBe('Геодезия');
  });
});

describe('переименование, объединение и удаление во всех данных', () => {
  const data = {
    lessons: [
      { id: 'l1', subject: 'Строительные материалы' },
      { id: 'l2', subject: 'Строительные Материалы' },
      { id: 'l3', subject: 'Физика' },
    ],
    deadlines: [
      { id: 'd1', subject: 'Строительные материалы' },
      { id: 'd2', subject: 'Геодезия' },
      { id: 'd3', subject: '' },
    ],
    todos: [{ id: 't1', subject: 'Строительные Материалы' }, { id: 't2' }, { id: 't3', subject: 'Геодезия' }],
  };

  it('переименование меняет пары, дедлайны и дела (все написания предмета)', () => {
    const next = renameSubject(data, ['Строительные Материалы', 'Строительные материалы'], 'Строительные материалы и изделия');
    expect(next.lessons.map((l) => l.subject)).toEqual(['Строительные материалы и изделия', 'Строительные материалы и изделия', 'Физика']);
    expect(next.deadlines.map((d) => d.subject)).toEqual(['Строительные материалы и изделия', 'Геодезия', '']);
    expect(next.todos.map((t) => t.subject)).toEqual(['Строительные материалы и изделия', undefined, 'Геодезия']);
    // Исходные данные не меняются.
    expect(data.lessons[0].subject).toBe('Строительные материалы');
  });

  it('объединение: несколько предметов → одно выбранное название', () => {
    const next = renameSubject(data, ['Физика', 'Геодезия'], 'Геодезия');
    expect(next.lessons[2].subject).toBe('Геодезия');
    expect(next.deadlines[1].subject).toBe('Геодезия');
    expect(next.todos[2].subject).toBe('Геодезия');
    expect(next.lessons[0].subject).toBe('Строительные материалы');
  });

  it('сколько записей с предметом — для подтверждения', () => {
    expect(subjectUsage(data, ['Геодезия'])).toEqual({ lessons: 0, deadlines: 1, todos: 1 });
    expect(subjectUsage(data, ['Физика'])).toEqual({ lessons: 1, deadlines: 0, todos: 0 });
  });

  it('удаление: есть пары — нельзя; нет пар — у дедлайнов и дел предмет убирается, сами они остаются', () => {
    const blocked = removeSubject(data, ['Физика']);
    expect(blocked).toEqual({ ok: false, lessons: 1 });

    const done = removeSubject(data, ['Геодезия']);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.cleared).toEqual({ deadlines: 1, todos: 1 });
    expect(done.data.deadlines).toHaveLength(3);
    expect(done.data.deadlines[1].subject).toBe('');
    expect(done.data.todos[2].subject).toBe('');
    expect(done.data.lessons).toBe(data.lessons);
  });

  it('числа словами', () => {
    expect(pluralRu(1, 'пара', 'пары', 'пар')).toBe('1 пара');
    expect(pluralRu(3, 'пара', 'пары', 'пар')).toBe('3 пары');
    expect(pluralRu(11, 'пара', 'пары', 'пар')).toBe('11 пар');
    expect(pluralRu(22, 'дело', 'дела', 'дел')).toBe('22 дела');
  });
});
