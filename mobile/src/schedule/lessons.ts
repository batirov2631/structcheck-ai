/**
 * Пары расписания: модель, проверка формы и выбор пар на день.
 * Чистые функции без React — их проверяют тесты.
 */

import type { Parity } from './week';

export type LessonType = 'lecture' | 'practice' | 'lab';
export type WeekRepeat = 'every' | 'even' | 'odd';

export const LESSON_TYPE_LABELS: Record<LessonType, string> = {
  lecture: 'Лекция',
  practice: 'Практика',
  lab: 'Лаборатория',
};

export const WEEK_REPEAT_LABELS: Record<WeekRepeat, string> = {
  every: 'Каждую неделю',
  even: 'Только чётные',
  odd: 'Только нечётные',
};

export interface Lesson {
  id: string;
  /** 0 — понедельник … 6 — воскресенье. */
  weekday: number;
  /** Начало и конец в минутах от полуночи: 8:30 → 510. */
  startMin: number;
  endMin: number;
  subject: string;
  room: string;
  teacher: string;
  type: LessonType;
  repeat: WeekRepeat;
}

export type LessonDraft = Omit<Lesson, 'id'>;

/** 510 → '08:30'. */
export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface LessonErrors {
  subject?: string;
  time?: string;
}

export function validateLesson(draft: LessonDraft): LessonErrors {
  const errors: LessonErrors = {};
  if (draft.subject.trim() === '') errors.subject = 'Укажите предмет';
  if (draft.endMin <= draft.startMin) errors.time = 'Конец пары должен быть позже начала';
  return errors;
}

export function hasErrors(errors: LessonErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Идёт ли пара на неделе с такой чётностью. */
export function occursInWeek(lesson: Pick<Lesson, 'repeat'>, parity: Parity): boolean {
  return lesson.repeat === 'every' || lesson.repeat === parity;
}

/** Пары дня недели на неделе с данной чётностью, по времени начала. */
export function lessonsForDay(lessons: readonly Lesson[], weekday: number, parity: Parity): Lesson[] {
  return lessons
    .filter((l) => l.weekday === weekday && occursInWeek(l, parity))
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
}

/** Убрать лишние пробелы перед сохранением. */
export function normalizeDraft(draft: LessonDraft): LessonDraft {
  return {
    ...draft,
    subject: draft.subject.trim(),
    room: draft.room.trim(),
    teacher: draft.teacher.trim(),
  };
}

export function newLessonId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---- хранение ----

const LESSONS_FORMAT_VERSION = 1;

export function serializeLessons(lessons: readonly Lesson[]): string {
  return JSON.stringify({ version: LESSONS_FORMAT_VERSION, lessons });
}

function isMinute(v: unknown): v is number {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) < 24 * 60;
}

function parseLesson(raw: unknown): Lesson | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const l = raw as Record<string, unknown>;
  const ok =
    typeof l.id === 'string' &&
    Number.isInteger(l.weekday) &&
    (l.weekday as number) >= 0 &&
    (l.weekday as number) <= 6 &&
    isMinute(l.startMin) &&
    isMinute(l.endMin) &&
    typeof l.subject === 'string' &&
    typeof l.room === 'string' &&
    typeof l.teacher === 'string' &&
    (l.type === 'lecture' || l.type === 'practice' || l.type === 'lab') &&
    (l.repeat === 'every' || l.repeat === 'even' || l.repeat === 'odd');
  if (!ok) return null;
  return {
    id: l.id as string,
    weekday: l.weekday as number,
    startMin: l.startMin as number,
    endMin: l.endMin as number,
    subject: l.subject as string,
    room: l.room as string,
    teacher: l.teacher as string,
    type: l.type as LessonType,
    repeat: l.repeat as WeekRepeat,
  };
}

/** Повреждённые записи пропускаются, остальные пары сохраняются. */
export function parseLessons(raw: string | null): Lesson[] {
  if (raw === null) return [];
  try {
    const data = JSON.parse(raw) as { version?: unknown; lessons?: unknown };
    if (data?.version !== LESSONS_FORMAT_VERSION || !Array.isArray(data.lessons)) return [];
    return data.lessons.map(parseLesson).filter((l): l is Lesson => l !== null);
  } catch {
    return [];
  }
}
