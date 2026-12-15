/**
 * Связь приложения с локальным сервером ИИ-чата (папка server/).
 * Ключ Gemini здесь не нужен и не хранится — он только на ноутбуке, в server/.env.
 * fetch передаётся параметром, чтобы тесты не ходили в сеть.
 */

import { aiTimeoutMs, apiFetch } from '../api/fetch';

export const DEFAULT_PORT = 8787;

export type UrlCheck = { ok: true; url: string } | { ok: false; error: string };

/**
 * Адрес из поля ввода → правильный адрес сервера.
 * '192.168.1.34' → 'http://192.168.1.34:8787'; 'http://192.168.1.34:8787/' → без «/» в конце.
 */
export function normalizeServerUrl(input: string): UrlCheck {
  let url = input.trim();
  if (url === '') return { ok: false, error: 'Введите адрес сервера' };
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  url = url.replace(/\/+$/, '');
  const m = /^(https?):\/\/([a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(url);
  if (!m) return { ok: false, error: 'Адрес вида http://192.168.1.34:8787' };
  const scheme = m[1].toLowerCase();
  // https (сервер в интернете, Render) — стандартный порт 443, его не дописываем; http (ноутбук) — 8787.
  if (!m[3] && scheme === 'https') return { ok: true, url: `https://${m[2].toLowerCase()}` };
  const port = m[3] ? Number(m[3]) : DEFAULT_PORT;
  if (port < 1 || port > 65535) return { ok: false, error: 'Порт — число от 1 до 65535' };
  return { ok: true, url: `${scheme}://${m[2]}:${port}` };
}

export const UNREACHABLE_MESSAGE =
  'Сервер ИИ не отвечает. Проверьте: ноутбук включён; запущено npm run dev (в окне есть строки ' +
  '[server]); телефон и ноутбук в одной сети (Wi-Fi или раздача с iPhone); Windows разрешила ' +
  'Node.js доступ в частной сети. Если адрес вписан вручную — он совпадает с тем, что напечатал сервер.';

/** «По нормам» — ответ только по фрагментам норм со ссылками; «Любой вопрос» — общий ответ ИИ (2026-12-15). */
export type ChatMode = 'norms' | 'general';

/** Плашка над ответом в режиме «Любой вопрос». */
export const GENERAL_NOTICE = 'Общий ответ, не по нормам РК. Может содержать ошибки';
/** Отказ сервера в режиме «По нормам» (server/src/rag.ts, NOT_FOUND_ANSWER) — для старого сервера без notFound. */
export const NOT_FOUND_TEXT = 'В найденных фрагментах норм ответа на этот вопрос нет';

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatPayload {
  question: string;
  role: 'student' | 'specialist';
  /** Например «Школа строительства · РПЗС». Личные данные не отправляем. */
  group: string;
  history: ChatTurn[];
  /** Прикреплённый расчёт («Задать вопрос по этому расчёту»): сводка до 3000 знаков. */
  calcContext?: string;
  /** Нет — «По нормам». */
  mode?: ChatMode;
}

/** Источник ответа: найденный фрагмент нормы (сервер ищет по нормам и отвечает только по ним). */
export interface ChatSource {
  /** «СП РК EN 1993-1-1:2005/2011, п. 6.2.3». */
  label: string;
  /** id документа в каталоге норм — по нему находим официальный файл. */
  docId: string;
  /** 'main' — основной текст, 'na' — национальное приложение. */
  part: string;
  number: string;
  title: string;
  edition: string | null;
  /** Страница PDF, если известна. */
  page: number | null;
  text: string;
}

/** Источники из ответа сервера; кривые записи отбрасываются. */
export function parseSources(raw: unknown): ChatSource[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => s as Record<string, unknown>)
    .filter((s) => typeof s?.label === 'string' && typeof s.text === 'string')
    .map((s) => ({
      label: s.label as string,
      docId: typeof s.docId === 'string' ? s.docId : '',
      part: s.part === 'na' ? 'na' : 'main',
      number: typeof s.number === 'string' ? s.number : '',
      title: typeof s.title === 'string' ? s.title : '',
      edition: typeof s.edition === 'string' ? s.edition : null,
      page: typeof s.page === 'number' ? s.page : null,
      text: s.text as string,
    }));
}

export type ChatOutcome =
  | { ok: true; answer: string; cached: boolean; sources: ChatSource[]; mode?: ChatMode; notFound?: true }
  | { ok: false; kind: 'unreachable' | 'timeout' | 'server'; code?: string; message: string };

async function request(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ res: Response } | { failure: 'unreachable' | 'timeout' }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return { res: await fetchFn(url, { ...init, signal: controller.signal }) };
  } catch (e) {
    return { failure: (e as Error)?.name === 'AbortError' ? 'timeout' : 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendChat(
  serverUrl: string,
  payload: ChatPayload,
  fetchFn: typeof fetch = apiFetch,
  // Сервер может попробовать две модели (35 с + 40 с) — ждём с запасом.
  timeoutMs = aiTimeoutMs(serverUrl),
): Promise<ChatOutcome> {
  const r = await request(
    fetchFn,
    `${serverUrl}/api/chat`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
    timeoutMs,
  );
  if ('failure' in r) {
    return r.failure === 'timeout'
      ? { ok: false, kind: 'timeout', message: 'Ответ идёт слишком долго. Попробуйте ещё раз.' }
      : { ok: false, kind: 'unreachable', message: UNREACHABLE_MESSAGE };
  }

  let data: unknown = null;
  try {
    data = await r.res.json();
  } catch {
    // не JSON — ниже общая ошибка
  }

  if (r.res.ok) {
    const d = data as { answer?: unknown; cached?: unknown; sources?: unknown; mode?: unknown; notFound?: unknown } | null;
    if (typeof d?.answer === 'string' && d.answer.trim() !== '') {
      const mode = d.mode === 'general' || d.mode === 'norms' ? d.mode : undefined;
      // «Ответа нет»: признак от сервера; старый сервер его не присылает — узнаём по тексту отказа.
      const notFound = d.notFound === true || (mode !== 'general' && d.answer.includes(NOT_FOUND_TEXT));
      return {
        ok: true,
        answer: d.answer,
        cached: d.cached === true,
        sources: parseSources(d.sources),
        ...(mode ? { mode } : {}),
        ...(notFound ? { notFound: true as const } : {}),
      };
    }
    return { ok: false, kind: 'server', message: 'Сервер прислал пустой ответ. Попробуйте ещё раз.' };
  }

  const err = (data as { error?: { code?: unknown; message?: unknown } } | null)?.error;
  return {
    ok: false,
    kind: 'server',
    code: typeof err?.code === 'string' ? err.code : undefined,
    message:
      typeof err?.message === 'string'
        ? err.message
        : `Сервер ответил ошибкой ${r.res.status}. Это точно сервер StructCheck? Проверьте адрес.`,
  };
}

export type HealthOutcome =
  | { ok: true; model: string; hasKey: boolean }
  | { ok: false; message: string };

/**
 * Тихо будим сервер в интернете при открытии веб-версии: один GET /api/health без повторов,
 * без баннера и без сообщений об ошибке. Пока человек вводит данные, Render успевает проснуться.
 */
export function warmUpServer(serverUrl: string, fetchFn: typeof fetch = (...a) => fetch(...a)): Promise<void> {
  return fetchFn(`${serverUrl}/api/health`, { method: 'GET', cache: 'no-store' }).then(
    () => undefined,
    () => undefined,
  );
}

/** «Проверить связь» в Профиле. */
export async function checkHealth(serverUrl: string, fetchFn: typeof fetch = apiFetch): Promise<HealthOutcome> {
  const r = await request(fetchFn, `${serverUrl}/api/health`, { method: 'GET' }, 5000);
  if ('failure' in r) return { ok: false, message: UNREACHABLE_MESSAGE };
  try {
    const d = (await r.res.json()) as { ok?: unknown; model?: unknown; hasKey?: unknown };
    if (r.res.ok && d.ok === true && typeof d.model === 'string') {
      return { ok: true, model: d.model, hasKey: d.hasKey === true };
    }
  } catch {
    // не JSON
  }
  return { ok: false, message: 'По этому адресу отвечает что-то другое, не сервер StructCheck. Проверьте адрес и порт.' };
}

/** Пауза между вопросами в приложении (вторая защита бесплатного лимита). */
/**
 * Сервер старой версии не знает режим «Любой вопрос» и отвечает по нормам (поля mode в ответе нет).
 * Такой ответ нельзя показывать под плашкой «Общий ответ» — приложение показывает эту ошибку.
 */
export const GENERAL_UNSUPPORTED_MESSAGE =
  'Сервер ИИ старой версии: режим «Любой вопрос» он ещё не знает. На ноутбуке — перезапустите npm run dev; ' +
  'сервер в интернете обновится после слияния в main.';

export function generalModeUnsupported(outcome: ChatOutcome, askMode: ChatMode): boolean {
  return askMode === 'general' && outcome.ok && outcome.mode !== 'general';
}

export const MIN_INTERVAL_MS = 3000;

/** Сколько секунд ещё ждать до следующего вопроса (0 — можно). */
export function secondsUntilNextSend(lastSentAt: number | null, now: number): number {
  if (lastSentAt === null) return 0;
  const left = lastSentAt + MIN_INTERVAL_MS - now;
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

/**
 * Последние реплики для контекста (ошибки не отправляем).
 * mode — только реплики этого режима: общие ответы не попадают в вопрос «По нормам» и наоборот
 * (реплика без режима считается «По нормам»).
 */
export function historyForRequest(
  messages: readonly { role: 'user' | 'assistant' | 'error'; text: string; mode?: ChatMode }[],
  max = 6,
  mode?: ChatMode,
): ChatTurn[] {
  return messages
    .filter((m) => mode === undefined || (m.mode ?? 'norms') === mode)
    .filter((m): m is { role: 'user' | 'assistant'; text: string } => m.role !== 'error')
    .slice(-max)
    .map((m) => ({ role: m.role, text: m.text }));
}

export type AccessCheckOutcome = { ok: true; required: boolean } | { ok: false; message: string };

/**
 * «Проверить код» на экране «Код доступа». Код передаём явно (ещё не сохранён в настройках).
 * Сервер на ноутбуке без ACCESS_CODE отвечает required: false — код не нужен.
 */
export async function checkAccessCode(
  serverUrl: string,
  code: string,
  fetchFn: typeof fetch = apiFetch,
): Promise<AccessCheckOutcome> {
  const r = await request(
    fetchFn,
    `${serverUrl}/api/access-check`,
    { method: 'POST', headers: { 'X-Access-Code': code.trim() } },
    aiTimeoutMs(serverUrl),
  );
  if ('failure' in r) {
    return { ok: false, message: r.failure === 'timeout' ? 'Сервер долго не отвечает. Попробуйте ещё раз.' : UNREACHABLE_MESSAGE };
  }
  let data: unknown = null;
  try {
    data = await r.res.json();
  } catch {
    // не JSON — ниже общая ошибка
  }
  if (r.res.ok) return { ok: true, required: (data as { required?: unknown } | null)?.required === true };
  if (r.res.status === 404) return { ok: false, message: 'Сервер устарел: перезапустите его (npm run dev или новая версия на Render).' };
  const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
  return { ok: false, message: typeof message === 'string' ? message : `Сервер ответил ошибкой ${r.res.status}.` };
}
