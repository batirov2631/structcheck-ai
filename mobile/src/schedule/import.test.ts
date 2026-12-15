import { describe, expect, it } from 'vitest';

import { clearPendingImport, importSchedule, peekPendingImport, setPendingImport } from './import-client';
import { buildSubjectList } from '../subjects/subjects';
import {
  applyExistingSubjects,
  countInvalid,
  countWithoutType,
  draftProblems,
  draftsFromServer,
  emptyImportDraft,
  mergeImported,
  ONLINE_ROOM,
  serverDayToWeekday,
  setTypeForMissing,
  sortDrafts,
  toLessonDraft,
  type ServerLesson,
} from './import';
import { lessonsForDay, type Lesson } from './lessons';
import { WEEKDAY_FULL } from './dates';

const MON: ServerLesson = {
  day: 1,
  start: '08:30',
  end: '09:50',
  subject: 'Строительная механика',
  type: 'lecture',
  room: '305',
  teacher: 'Преподаватель А.',
  week: 'all',
};

describe('день недели: сервер 1 = пн → приложение 0 = пн (расписание не сдвигается)', () => {
  it('1…6 → 0…5; другое — «не распознано»', () => {
    expect([1, 2, 3, 4, 5, 6].map(serverDayToWeekday)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const bad of [0, 7, null, 2.5]) expect(serverDayToWeekday(bad)).toBeNull();
  });

  it('понедельник с фото → понедельник на «Неделе», суббота → суббота', () => {
    const [mon, sat] = draftsFromServer([MON, { ...MON, day: 6, subject: 'Геодезия' }]);
    const saved = mergeImported([], [toLessonDraft(mon)!, toLessonDraft(sat)!], 'replace', () => Math.random().toString(36));
    // «Неделя» показывает пары дня через lessonsForDay(weekday) и подпись WEEKDAY_FULL[weekday].
    const monday = WEEKDAY_FULL.indexOf('Понедельник');
    const saturday = WEEKDAY_FULL.indexOf('Суббота');
    expect(lessonsForDay(saved.lessons, monday, 'odd').map((l) => l.subject)).toEqual(['Строительная механика']);
    expect(lessonsForDay(saved.lessons, saturday, 'odd').map((l) => l.subject)).toEqual(['Геодезия']);
    expect(lessonsForDay(saved.lessons, monday + 1, 'odd')).toEqual([]);
  });
});

describe('ответ сервера → черновики пар', () => {
  it('полная пара: время в минутах, неделя «все» → каждую неделю, ничего не помечено', () => {
    const [d] = draftsFromServer([MON]);
    expect(d).toMatchObject({ weekday: 0, startMin: 510, endMin: 590, subject: 'Строительная механика', type: 'lecture', room: '305', repeat: 'every' });
    expect(Object.values(d.unrecognized).every((v) => v === false)).toBe(true);
    expect(draftProblems(d)).toEqual([]);
  });

  it('пустые поля → «не распознано»; неделя не распознана → «Каждую неделю» с пометкой', () => {
    const [d] = draftsFromServer([{ day: null, start: null, end: null, subject: null, type: null, room: null, teacher: null, week: null }]);
    expect(d.repeat).toBe('every');
    expect(d.unrecognized).toEqual({ weekday: true, time: true, subject: true, type: true, room: true, teacher: true, repeat: true });
    expect(draftProblems(d)).toEqual(['weekday', 'time', 'subject', 'type']);
  });

  it('чётная / нечётная неделя переносится', () => {
    const [even, odd] = draftsFromServer([{ ...MON, week: 'even' }, { ...MON, week: 'odd' }]);
    expect(even.repeat).toBe('even');
    expect(odd.repeat).toBe('odd');
  });

  it('неверное время отбраковывается: «8.30», «25:00», конец раньше начала', () => {
    const drafts = draftsFromServer([
      { ...MON, start: '8.30' },
      { ...MON, end: '25:00' },
      { ...MON, start: '10:00', end: '09:50' },
    ]);
    expect(drafts[0].startMin).toBeNull();
    expect(drafts[1].endMin).toBeNull();
    expect([drafts[2].startMin, drafts[2].endMin]).toEqual([null, null]);
    expect(drafts.every((d) => draftProblems(d).includes('time'))).toBe(true);
  });

  it('сортировка: по дню и времени, нераспознанный день — в конце', () => {
    const drafts = sortDrafts(draftsFromServer([{ ...MON, day: null }, { ...MON, day: 2, start: '10:00', end: '11:20' }, { ...MON, day: 2 }, MON]));
    expect(drafts.map((d) => [d.weekday, d.startMin])).toEqual([[0, 510], [1, 510], [1, 600], [null, 510]]);
  });
});

describe('онлайн-пары (решение автора 2026-12-16)', () => {
  const ONLINE: ServerLesson = { ...MON, room: null, online: true };

  it('онлайн + тип указан → берём тип ИИ, без пометки «предположено»', () => {
    const [d] = draftsFromServer([{ ...ONLINE, type: 'practice' }]);
    expect(d.type).toBe('practice');
    expect(d.typeAssumed).toBe(false);
    expect(d.online).toBe(true);
  });

  it('онлайн без типа → код ставит «Лекция» с пометкой «предположено»; сохранять можно без исправления', () => {
    const [d] = draftsFromServer([{ ...ONLINE, type: null }]);
    expect(d.type).toBe('lecture');
    expect(d.typeAssumed).toBe(true);
    expect(draftProblems(d)).toEqual([]);
    expect(toLessonDraft(d)?.type).toBe('lecture');
  });

  it('не онлайн без типа → как раньше «не распознано», сохранить нельзя', () => {
    for (const online of [false, null, undefined]) {
      const [d] = draftsFromServer([{ ...MON, type: null, online }]);
      expect(d.type).toBeNull();
      expect(d.typeAssumed).toBe(false);
      expect(draftProblems(d)).toEqual(['type']);
    }
  });

  it('аудитория онлайн-пары — «Онлайн», если другой не указано; указанная — сохраняется', () => {
    const [noRoom, withRoom, offline] = draftsFromServer([ONLINE, { ...ONLINE, room: 'Zoom 1' }, { ...MON, room: null }]);
    expect(noRoom.room).toBe(ONLINE_ROOM);
    expect(noRoom.unrecognized.room).toBe(false);
    expect(withRoom.room).toBe('Zoom 1');
    expect(offline.room).toBe('');
    expect(offline.unrecognized.room).toBe(true);
  });

  it('«Задать тип всем нераспознанным» меняет и предположенные типы, распознанные — нет', () => {
    const drafts = draftsFromServer([{ ...ONLINE, type: null }, { ...MON, type: null }, { ...ONLINE, type: 'lab' }]);
    expect(countWithoutType(drafts)).toBe(2);
    const fixed = setTypeForMissing(drafts, 'practice');
    expect(fixed.map((d) => d.type)).toEqual(['practice', 'practice', 'lab']);
    expect(fixed.every((d) => !d.typeAssumed)).toBe(true);
    expect(countWithoutType(fixed)).toBe(0);
  });
});

describe('проверка и «Задать тип всем нераспознанным»', () => {
  it('сохранить нельзя без дня, времени, предмета и типа; аудитория и преподаватель — необязательны', () => {
    const [ok, noType] = draftsFromServer([{ ...MON, room: null, teacher: null }, { ...MON, type: null }]);
    expect(toLessonDraft(ok)).toMatchObject({ room: '', teacher: '' });
    expect(toLessonDraft(noType)).toBeNull();
    expect(countInvalid([ok, noType])).toBe(1);
    expect(draftProblems(emptyImportDraft())).toEqual(['weekday', 'time', 'subject', 'type']);
  });

  it('тип ставится только парам без типа', () => {
    const drafts = draftsFromServer([{ ...MON, type: null }, { ...MON, type: 'lab' }, { ...MON, type: null }]);
    expect(countWithoutType(drafts)).toBe(2);
    const fixed = setTypeForMissing(drafts, 'practice');
    expect(fixed.map((d) => d.type)).toEqual(['practice', 'lab', 'practice']);
    expect(countWithoutType(fixed)).toBe(0);
  });
});

describe('«Заменить расписание» и «Добавить к текущему»', () => {
  const current: Lesson[] = [
    { id: 'old-1', weekday: 0, startMin: 510, endMin: 590, subject: 'Строительная механика', room: '305', teacher: '', type: 'lecture', repeat: 'every' },
    { id: 'old-2', weekday: 2, startMin: 600, endMin: 680, subject: 'Физкультура', room: '', teacher: '', type: 'practice', repeat: 'every' },
  ];
  const imported = draftsFromServer([MON, { ...MON, day: 3, subject: 'Геодезия' }]).map((d) => toLessonDraft(d)!);
  let n = 0;
  const id = () => `new-${++n}`;

  it('заменить: остаются только импортированные', () => {
    const r = mergeImported(current, imported, 'replace', id);
    expect(r.lessons.map((l) => l.subject)).toEqual(['Строительная механика', 'Геодезия']);
    expect(r.added).toBe(2);
    expect(r.lessons.some((l) => l.id.startsWith('old'))).toBe(false);
  });

  it('добавить: текущие сохраняются, точный повтор не добавляется (регистр и пробелы не важны)', () => {
    const r = mergeImported(current, [...imported, { ...imported[1], subject: '  геодезия ' }], 'append', id);
    expect(r.lessons.map((l) => l.subject)).toEqual(['Строительная механика', 'Физкультура', 'Геодезия']);
    expect(r.added).toBe(1);
    expect(r.skipped).toBe(2);
  });

  it('та же пара в другой день или на другой неделе — не повтор', () => {
    const r = mergeImported(current, [{ ...imported[0], weekday: 1 }, { ...imported[0], repeat: 'even' }], 'append', id);
    expect(r.added).toBe(2);
  });
});

describe('запрос импорта к серверу', () => {
  const fake = (status: number, body: unknown) =>
    (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it('текст уходит на /api/schedule; ответ → черновики', async () => {
    let url = '';
    let sent: Record<string, unknown> = {};
    const spy = (async (u: string, init: RequestInit) => {
      url = u;
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ lessons: [MON] }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await importSchedule('http://x:1', { text: 'Пн 08:30 Механика' }, spy);
    expect(url).toBe('http://x:1/api/schedule');
    expect(sent).toEqual({ text: 'Пн 08:30 Механика' });
    expect(r.ok && r.drafts[0].weekday).toBe(0);
  });

  it('ошибка сервера — его текст; кривые записи отбрасываются; пусто — «не найдено»', async () => {
    const err = await importSchedule('http://x:1', { text: 'х'.repeat(20) }, fake(422, { error: { message: 'Расписание не найдено.' } }));
    expect(err).toEqual({ ok: false, message: 'Расписание не найдено.' });
    const junk = await importSchedule('http://x:1', { text: 'х'.repeat(20) }, fake(200, { lessons: [{ day: 'пн' }, MON] }));
    expect(junk.ok && junk.drafts.length).toBe(1);
    const empty = await importSchedule('http://x:1', { text: 'х'.repeat(20) }, fake(200, { lessons: [] }));
    expect(empty.ok).toBe(false);
  });

  it('черновики для экрана проверки читаются повторно и очищаются при закрытии экрана', () => {
    setPendingImport(draftsFromServer([MON]));
    // Повторная отрисовка экрана получает те же пары, а не пустой список.
    expect(peekPendingImport()).toHaveLength(1);
    expect(peekPendingImport()).toHaveLength(1);
    clearPendingImport();
    expect(peekPendingImport()).toBeNull();
  });
});

describe('импорт: предметы без дублей', () => {
  it('почти совпадает с существующим — подставляется существующее название; новый — как есть', () => {
    const existing = buildSubjectList(['Инженерная компьютерная графика', 'Строительные материалы']);
    const drafts = draftsFromServer([
      { ...MON, subject: 'Инженерная и компьютерная графика' },
      { ...MON, subject: 'строительные Материалы' },
      { ...MON, subject: 'Геодезия' },
      { ...MON, subject: null },
    ]);
    expect(applyExistingSubjects(drafts, existing).map((d) => d.subject)).toEqual([
      'Инженерная компьютерная графика',
      'Строительные материалы',
      'Геодезия',
      '',
    ]);
  });
});
