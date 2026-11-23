/**
 * ИИ по одному документу норм — связь с локальным сервером:
 *   GET  /api/norms/indexed — какие документы проиндексированы (кнопки ИИ показываем только для них);
 *   POST /api/norms/summary — «Кратко о документе»;
 *   POST /api/norms/ask     — вопрос по документу, ответ со ссылками на пункты.
 * Личные данные не отправляем: только id документа и текст вопроса.
 * fetch передаётся параметром, чтобы тесты не ходили в сеть.
 */

import { UNREACHABLE_MESSAGE } from '../chat/client';

export interface AskSource {
  /** «п. 6.2.3», «НП п. 2.1 (изм. 2021)». */
  label: string;
  /** Страница PDF, если известна. */
  page: number | null;
  /** Текст фрагмента. */
  text: string;
}

export interface AskTurn {
  role: 'user' | 'assistant';
  text: string;
}

export type Failure = { ok: false; message: string; code?: string };

async function call(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ ok: true; data: Record<string, unknown> } | Failure> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(url, { ...init, signal: controller.signal });
  } catch (e) {
    return {
      ok: false,
      message: (e as Error)?.name === 'AbortError' ? 'ИИ слишком долго отвечает. Попробуйте ещё раз.' : UNREACHABLE_MESSAGE,
    };
  } finally {
    clearTimeout(timer);
  }
  let data: Record<string, unknown> | null = null;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // не JSON
  }
  if (res.ok && data) return { ok: true, data };
  if (res.status === 404 && !(data?.error as { code?: string } | undefined)?.code) {
    return { ok: false, message: 'Сервер не знает ИИ по нормам. Перезапустите npm run dev.' };
  }
  const err = data?.error as { message?: unknown; code?: unknown } | undefined;
  return {
    ok: false,
    code: typeof err?.code === 'string' ? err.code : undefined,
    message: typeof err?.message === 'string' ? err.message : `Сервер ответил ошибкой ${res.status}.`,
  };
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** Какие документы проиндексированы. ready=false — индекс есть, но не задана модель эмбеддингов. */
export async function fetchIndexed(
  serverUrl: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true; ready: boolean; docIds: string[] } | Failure> {
  const r = await call(fetchFn, `${serverUrl}/api/norms/indexed`, { method: 'GET' }, 8_000);
  if (!r.ok) return r;
  const docs = Array.isArray(r.data.documents) ? (r.data.documents as { docId?: unknown }[]) : [];
  return {
    ok: true,
    ready: r.data.ready === true,
    docIds: docs.map((d) => d.docId).filter((x): x is string => typeof x === 'string'),
  };
}

export async function fetchSummary(
  serverUrl: string,
  docId: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true; summary: string; note: string } | Failure> {
  const r = await call(fetchFn, `${serverUrl}/api/norms/summary`, json({ docId }), 65_000);
  if (!r.ok) return r;
  const summary = typeof r.data.summary === 'string' ? r.data.summary : '';
  if (!summary) return { ok: false, message: 'Пустой ответ. Попробуйте ещё раз.' };
  return { ok: true, summary, note: typeof r.data.note === 'string' ? r.data.note : '' };
}

export async function askDocument(
  serverUrl: string,
  payload: { docId: string; question: string; history: AskTurn[] },
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true; answer: string; note: string; sources: AskSource[] } | Failure> {
  const r = await call(fetchFn, `${serverUrl}/api/norms/ask`, json(payload), 75_000);
  if (!r.ok) return r;
  const answer = typeof r.data.answer === 'string' ? r.data.answer : '';
  if (!answer) return { ok: false, message: 'Пустой ответ. Попробуйте ещё раз.' };
  const sources = (Array.isArray(r.data.sources) ? r.data.sources : [])
    .map((s) => s as Record<string, unknown>)
    .filter((s) => typeof s.label === 'string' && typeof s.text === 'string')
    .map((s) => ({ label: s.label as string, text: s.text as string, page: typeof s.page === 'number' ? s.page : null }));
  return { ok: true, answer, note: typeof r.data.note === 'string' ? r.data.note : '', sources };
}
