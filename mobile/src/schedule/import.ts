/**
 * Импорт расписания с помощью ИИ (2026-12-16): ответ сервера (/api/schedule) → черновики пар для экрана проверки
 * → пары расписания. Чистые функции без React — их проверяют тесты.
 *
 * День: сервер присылает 1 — понедельник … 6 — суббота, в приложении 0 — понедельник (schedule/lessons.ts).
 * Не распознано (null) — поле пустое с пометкой; сохранить можно, когда заполнены день, время, предмет и тип.
 * Неделя не распознана — «Каждую неделю» (решение автора 2026-12-16).
 * Онлайн-пара без типа — «Лекция» с пометкой «предположено» (ставит этот код, не ИИ); аудитория — «Онлайн»,
 * если другой не указано (решение автора 2026-12-16).
 */

import { matchExistingSubject, type SubjectEntry } from '../subjects/subjects';

import { formatTime, type Lesson, type LessonDraft, type LessonType, type WeekRepeat } from './lessons';

/** Пара, как её присылает сервер (server/src/schedule.ts). */
export interface ServerLesson {
  day: number | null;
  start: string | null;
  end: string | null;
  subject: string | null;
  type: LessonType | null;
  room: string | null;
  teacher: string | null;
  week: 'all' | 'even' | 'odd' | null;
  /** Онлайн-занятие (true / false / null — неясно). У старого сервера поля нет. */
  online?: boolean | null;
}

/** Тип онлайн-пары, если он не указан, — «Лекция» с пометкой «предположено». */
export const ONLINE_DEFAULT_TYPE: LessonType = 'lecture';
/** Аудитория онлайн-пары, если другой не указано. */
export const ONLINE_ROOM = 'Онлайн';

/** Черновик пары на экране проверки. null — «не распознано». */
export interface ImportDraft {
  key: string;
  /** 0 — понедельник … 5 — суббота (как в приложении). */
  weekday: number | null;
  /** Минуты от полуночи. */
  startMin: number | null;
  endMin: number | null;
  subject: string;
  type: LessonType | null;
  room: string;
  teacher: string;
  repeat: WeekRepeat;
  /** Онлайн-занятие (по пометке, которую нашёл ИИ). */
  online: boolean;
  /** Тип не распознан и поставлен кодом по умолчанию (онлайн → лекция): показываем «проверьте». */
  typeAssumed: boolean;
  /** Что ИИ не распознал — для пометки «не распознано» (у необязательных полей тоже). */
  unrecognized: {
    weekday: boolean;
    time: boolean;
    subject: boolean;
    type: boolean;
    room: boolean;
    teacher: boolean;
    repeat: boolean;
  };
}

/** День с сервера (1 = пн … 6 = сб) → день приложения (0 = пн … 5 = сб); неверный — null. */
export function serverDayToWeekday(day: number | null): number | null {
  return day !== null && Number.isInteger(day) && day >= 1 && day <= 6 ? day - 1 : null;
}

/** «08:30» → 510; неверное — null. */
export function parseHhMm(t: string | null): number | null {
  if (t === null) return null;
  const m = /^(\d{2}):(\d{2})$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h <= 23 && min <= 59 ? h * 60 + min : null;
}

const WEEK_TO_REPEAT: Record<'all' | 'even' | 'odd', WeekRepeat> = { all: 'every', even: 'even', odd: 'odd' };

let keySeq = 0;
export function newDraftKey(): string {
  keySeq += 1;
  return `imp-${keySeq}`;
}

/** Ответ сервера → черновики пар (по дням и времени). */
export function draftsFromServer(lessons: readonly ServerLesson[]): ImportDraft[] {
  return lessons.map((l) => {
    const weekday = serverDayToWeekday(l.day);
    let startMin = parseHhMm(l.start);
    let endMin = parseHhMm(l.end);
    // Конец не позже начала — какое-то время распознано неверно: оба «не распознано».
    if (startMin !== null && endMin !== null && endMin <= startMin) {
      startMin = null;
      endMin = null;
    }
    const subject = (l.subject ?? '').trim();
    const online = l.online === true;
    const typeAssumed = online && l.type === null;
    const room = (l.room ?? '').trim();
    return {
      key: newDraftKey(),
      weekday,
      startMin,
      endMin,
      subject,
      type: typeAssumed ? ONLINE_DEFAULT_TYPE : l.type,
      room: room === '' && online ? ONLINE_ROOM : room,
      teacher: (l.teacher ?? '').trim(),
      repeat: l.week ? WEEK_TO_REPEAT[l.week] : 'every',
      online,
      typeAssumed,
      unrecognized: {
        weekday: weekday === null,
        time: startMin === null || endMin === null,
        subject: subject === '',
        type: l.type === null,
        room: room === '' && !online,
        teacher: l.teacher === null,
        repeat: l.week === null,
      },
    };
  });
}

/** Пустой черновик для «Добавить пару» (всё нужно указать). */
export function emptyImportDraft(): ImportDraft {
  return {
    key: newDraftKey(),
    weekday: null,
    startMin: null,
    endMin: null,
    subject: '',
    type: null,
    room: '',
    teacher: '',
    repeat: 'every',
    online: false,
    typeAssumed: false,
    unrecognized: { weekday: false, time: false, subject: false, type: false, room: false, teacher: false, repeat: false },
  };
}

export type DraftProblem = 'weekday' | 'time' | 'subject' | 'type';

/** Чего не хватает для сохранения: день, время (конец позже начала), предмет, тип. */
export function draftProblems(d: ImportDraft): DraftProblem[] {
  const p: DraftProblem[] = [];
  if (d.weekday === null || d.weekday < 0 || d.weekday > 6) p.push('weekday');
  if (d.startMin === null || d.endMin === null || d.endMin <= d.startMin) p.push('time');
  if (d.subject.trim() === '') p.push('subject');
  if (d.type === null) p.push('type');
  return p;
}

/** Сколько пар ещё нужно исправить перед «Сохранить». */
export function countInvalid(drafts: readonly ImportDraft[]): number {
  return drafts.filter((d) => draftProblems(d).length > 0).length;
}

/** У скольких пар тип не задан или предположен (для кнопки «Задать тип всем нераспознанным»). */
export function countWithoutType(drafts: readonly ImportDraft[]): number {
  return drafts.filter((d) => d.type === null || d.typeAssumed).length;
}

/** «Задать тип всем нераспознанным»: тип ставится там, где его нет или он предположен (онлайн → лекция). */
export function setTypeForMissing(drafts: readonly ImportDraft[], type: LessonType): ImportDraft[] {
  return drafts.map((d) => (d.type === null || d.typeAssumed ? { ...d, type, typeAssumed: false } : d));
}

/** Готовый черновик → пара расписания; не готов — null. */
export function toLessonDraft(d: ImportDraft): LessonDraft | null {
  if (draftProblems(d).length > 0) return null;
  return {
    weekday: d.weekday!,
    startMin: d.startMin!,
    endMin: d.endMin!,
    subject: d.subject.trim(),
    type: d.type!,
    room: d.room.trim(),
    teacher: d.teacher.trim(),
    repeat: d.repeat,
  };
}

export type ImportMode = 'append' | 'replace';

/** Та же пара: день, время, предмет (без учёта регистра и пробелов) и повтор. */
function sameLesson(a: LessonDraft, b: LessonDraft): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  return (
    a.weekday === b.weekday &&
    a.startMin === b.startMin &&
    a.endMin === b.endMin &&
    a.repeat === b.repeat &&
    norm(a.subject) === norm(b.subject)
  );
}

/**
 * Итоговое расписание. «Заменить» — только импортированные пары; «Добавить к текущему» — текущие + новые,
 * точные повторы (та же пара уже есть или повторяется в импорте) не добавляются.
 */
export function mergeImported(
  current: readonly Lesson[],
  imported: readonly LessonDraft[],
  mode: ImportMode,
  newId: () => string,
): { lessons: Lesson[]; added: number; skipped: number } {
  const base: Lesson[] = mode === 'replace' ? [] : [...current];
  let added = 0;
  let skipped = 0;
  for (const d of imported) {
    if (base.some((l) => sameLesson(l, d))) {
      skipped += 1;
      continue;
    }
    base.push({ id: newId(), ...d });
    added += 1;
  }
  return { lessons: base, added, skipped };
}

/** Порядок на экране проверки: по дню (нераспознанный — в конце), затем по времени. */
export function sortDrafts(drafts: readonly ImportDraft[]): ImportDraft[] {
  return [...drafts].sort(
    (a, b) => (a.weekday ?? 99) - (b.weekday ?? 99) || (a.startMin ?? 9999) - (b.startMin ?? 9999),
  );
}

/** «08:30–09:50» или «время не распознано». */
export function draftTimeLabel(d: ImportDraft): string {
  return d.startMin !== null && d.endMin !== null ? `${formatTime(d.startMin)}–${formatTime(d.endMin)}` : 'время не распознано';
}

/**
 * Предмет почти совпадает с уже существующим (регистр, ё/е, 1–2 буквы, пропущенное «и») — подставляем существующее
 * название, чтобы в списке предметов не появлялись дубли (2026-12-16). Новый предмет остаётся как есть.
 */
export function applyExistingSubjects(drafts: readonly ImportDraft[], existing: readonly SubjectEntry[]): ImportDraft[] {
  return drafts.map((d) => (d.subject === '' ? d : { ...d, subject: matchExistingSubject(d.subject, existing) }));
}
