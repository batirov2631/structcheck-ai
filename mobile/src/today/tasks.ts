/**
 * Дела на день и дедлайны: модели, хранение и разбор дедлайнов на
 * «просрочено / ближайшие / сдано». Чистые функции — их проверяют тесты.
 */

import { daysBetween, isIsoDate, type IsoDate } from '../schedule/dates';

export interface Todo {
  id: string;
  title: string;
  /** День, на который запланировано дело. */
  date: IsoDate;
  done: boolean;
  /** Предмет (2026-12-16, необязательно; у старых дел нет). */
  subject?: string;
}

export interface Deadline {
  id: string;
  title: string;
  subject: string;
  date: IsoDate;
  /** Отмечено «сдано». */
  done: boolean;
}

export type DeadlineDraft = Omit<Deadline, 'id' | 'done'>;

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Дела на день: сначала невыполненные, порядок добавления сохраняется. */
export function todosForDate(todos: readonly Todo[], date: IsoDate): Todo[] {
  const day = todos.filter((t) => t.date === date);
  return [...day.filter((t) => !t.done), ...day.filter((t) => t.done)];
}

/**
 * Показывать ли блок «Дела на сегодня» (2026-12-16): только если на сегодня есть дела (сделанные тоже).
 * Пусто — блока нет, внизу «Главной» одна строка «Добавить дело».
 */
export function todosBlockVisible(todos: readonly Todo[], date: IsoDate): boolean {
  return todosForDate(todos, date).length > 0;
}

export interface DeadlineGroups {
  /** Срок прошёл, не сдано. Самые старые сверху. */
  overdue: Deadline[];
  /** Срок сегодня или позже, не сдано. Ближайшие сверху. */
  upcoming: Deadline[];
  /** Сдано. Последние по сроку сверху. */
  done: Deadline[];
}

export function groupDeadlines(deadlines: readonly Deadline[], today: IsoDate): DeadlineGroups {
  const byDate = (a: Deadline, b: Deadline) => daysBetween(b.date, a.date);
  const open = deadlines.filter((d) => !d.done);
  return {
    overdue: open.filter((d) => daysBetween(today, d.date) < 0).sort(byDate),
    upcoming: open.filter((d) => daysBetween(today, d.date) >= 0).sort(byDate),
    done: deadlines.filter((d) => d.done).sort((a, b) => byDate(b, a)),
  };
}

export function validateDeadline(draft: DeadlineDraft): { title?: string } {
  return draft.title.trim() === '' ? { title: 'Укажите название' } : {};
}

// ---- хранение ----

const FORMAT_VERSION = 1;

export function serializeList<T>(items: readonly T[]): string {
  return JSON.stringify({ version: FORMAT_VERSION, items });
}

function parseList<T>(raw: string | null, parseItem: (v: Record<string, unknown>) => T | null): T[] {
  if (raw === null) return [];
  try {
    const data = JSON.parse(raw) as { version?: unknown; items?: unknown };
    if (data?.version !== FORMAT_VERSION || !Array.isArray(data.items)) return [];
    return data.items
      .map((v) => (typeof v === 'object' && v !== null ? parseItem(v as Record<string, unknown>) : null))
      .filter((v): v is T => v !== null);
  } catch {
    return [];
  }
}

export function parseTodos(raw: string | null): Todo[] {
  return parseList(raw, (v) =>
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    isIsoDate(v.date) &&
    typeof v.done === 'boolean'
      ? {
          id: v.id,
          title: v.title,
          date: v.date,
          done: v.done,
          ...(typeof v.subject === 'string' && v.subject.trim() !== '' ? { subject: v.subject } : {}),
        }
      : null,
  );
}

export function parseDeadlines(raw: string | null): Deadline[] {
  return parseList(raw, (v) =>
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.subject === 'string' &&
    isIsoDate(v.date) &&
    typeof v.done === 'boolean'
      ? { id: v.id, title: v.title, subject: v.subject, date: v.date, done: v.done }
      : null,
  );
}
