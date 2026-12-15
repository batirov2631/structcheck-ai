/**
 * Импорт расписания: отправка фото или текста на сервер (/api/schedule) и разбор ответа.
 * Черновики пар между меню «Импорт» и экраном проверки живут в памяти (pendingImport), на телефон не сохраняются.
 * fetch передаётся параметром, чтобы тесты не ходили в сеть.
 */

import { aiTimeoutMs, apiFetch } from '../api/fetch';
import { UNREACHABLE_MESSAGE } from '../chat/client';
import { draftsFromServer, type ImportDraft, type ServerLesson } from './import';

export type SchedulePayload = { imageBase64: string; mimeType: 'image/jpeg' | 'image/png' } | { text: string };

export type ScheduleOutcome = { ok: true; drafts: ImportDraft[] } | { ok: false; message: string };

function isServerLesson(x: unknown): x is ServerLesson {
  if (typeof x !== 'object' || x === null) return false;
  const l = x as Record<string, unknown>;
  const strOrNull = (v: unknown) => v === null || typeof v === 'string';
  return (
    (l.day === null || typeof l.day === 'number') &&
    strOrNull(l.start) &&
    strOrNull(l.end) &&
    strOrNull(l.subject) &&
    (l.type === null || l.type === 'lecture' || l.type === 'practice' || l.type === 'lab') &&
    strOrNull(l.room) &&
    strOrNull(l.teacher) &&
    (l.week === null || l.week === 'all' || l.week === 'even' || l.week === 'odd') &&
    (l.online === undefined || l.online === null || typeof l.online === 'boolean')
  );
}

export async function importSchedule(
  serverUrl: string,
  payload: SchedulePayload,
  fetchFn: typeof fetch = apiFetch,
  timeoutMs = aiTimeoutMs(serverUrl),
): Promise<ScheduleOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(`${serverUrl}/api/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (e) {
    return {
      ok: false,
      message: (e as Error)?.name === 'AbortError' ? 'Распознавание идёт слишком долго. Попробуйте ещё раз.' : UNREACHABLE_MESSAGE,
    };
  } finally {
    clearTimeout(timer);
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // не JSON — ниже общая ошибка
  }
  if (res.ok) {
    const list = (data as { lessons?: unknown } | null)?.lessons;
    if (Array.isArray(list)) {
      const lessons = list.filter(isServerLesson);
      if (lessons.length > 0) return { ok: true, drafts: draftsFromServer(lessons) };
    }
    return { ok: false, message: 'Расписание не найдено. Попробуйте другое фото или вставьте текст.' };
  }
  const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
  return {
    ok: false,
    message: typeof message === 'string' ? message : `Сервер ответил ошибкой ${res.status}. Проверьте адрес сервера.`,
  };
}

// ---- черновики для экрана проверки (в памяти) ----

let pending: ImportDraft[] | null = null;

export function setPendingImport(drafts: ImportDraft[]): void {
  pending = drafts;
}

/**
 * Черновики для экрана проверки. Читаются сколько угодно раз: React в собранной версии может
 * отбросить первую отрисовку экрана и повторить её — при «забрать один раз» вторая получала
 * пустой список («Пар: 0», 2026-12-16). Очищает экран, когда закрывается (clearPendingImport).
 */
export function peekPendingImport(): ImportDraft[] | null {
  return pending;
}

export function clearPendingImport(): void {
  pending = null;
}
