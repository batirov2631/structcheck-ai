/**
 * fetch для запросов к серверу ИИ.
 *  - добавляет заголовки X-Access-Code и X-Device-Id (api/access-store);
 *  - сервер в интернете (https://, Render) после 15 минут простоя засыпает и просыпается ~1 минуту.
 *    Пока он спит, запрос падает без ответа (браузер не пускает страницу-заглушку Render) или приходит
 *    502/503/504 не из нашего сервера (не JSON). Тогда показываем «Сервер ИИ запускается…» и повторяем
 *    запрос каждые RETRY_PAUSE_MS, всего до WAKE_LIMIT_MS. Наш сервер всегда отвечает JSON —
 *    его ошибки («Gemini перегружен» и т. п.) не повторяем.
 *  - ноутбук (http://) не засыпает: там ошибку показываем сразу, как раньше.
 * Чистая логика: зависимости (fetch, часы, пауза) передаются параметрами — так её проверяют тесты.
 */

import { accessHeaders } from './access-store';

export const WAKE_LIMIT_MS = 90_000;
export const RETRY_PAUSE_MS = 5_000;

/** Сервер в интернете (может засыпать) — по адресу https://. */
export function isRemoteServer(url: string): boolean {
  return /^https:\/\//i.test(url);
}

/** Сколько ждать ответа ИИ: удалённому серверу — с запасом на пробуждение (~1 мин) и две модели Gemini. */
export function aiTimeoutMs(serverUrl: string): number {
  return isRemoteServer(serverUrl) ? 170_000 : 85_000;
}

// ---------- «Сервер ИИ запускается» ----------

let waking = false;
const listeners = new Set<() => void>();

export function isServerWaking(): boolean {
  return waking;
}

export function subscribeServerWaking(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

function setWaking(v: boolean) {
  if (waking === v) return;
  waking = v;
  for (const l of listeners) l();
}

/** Ответ — не от нашего сервера, а от спящего Render (502/503/504 без JSON или HTML-страница). */
export function looksAsleep(res: Pick<Response, 'status' | 'headers'>): boolean {
  const type = res.headers.get('content-type') ?? '';
  if (type.includes('application/json')) return false;
  return res.status === 502 || res.status === 503 || res.status === 504 || type.includes('text/html');
}

function urlOf(input: RequestInfo | URL): string {
  return typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
}

export interface WakeDeps {
  fetchFn: typeof fetch;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

const realDeps: WakeDeps = {
  fetchFn: (...a) => fetch(...a),
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

/** fetch с заголовками доступа и ожиданием пробуждения удалённого сервера. */
export async function apiFetchWith(deps: WakeDeps, input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = { ...accessHeaders(), ...((init.headers as Record<string, string> | undefined) ?? {}) };
  const request = () => deps.fetchFn(input, { ...init, headers });
  if (!isRemoteServer(urlOf(input))) return request();

  const started = deps.now();
  try {
    for (;;) {
      let asleep: boolean;
      let res: Response | null = null;
      let error: unknown = null;
      try {
        res = await request();
        asleep = looksAsleep(res);
      } catch (e) {
        // Отмена по таймауту клиента — не «сон», отдаём как есть.
        if ((e as Error)?.name === 'AbortError') throw e;
        error = e;
        asleep = true;
      }
      if (!asleep && res) return res;
      if (deps.now() - started + RETRY_PAUSE_MS > WAKE_LIMIT_MS || init.signal?.aborted) {
        if (res) return res;
        throw error;
      }
      setWaking(true);
      await deps.sleep(RETRY_PAUSE_MS);
    }
  } finally {
    setWaking(false);
  }
}

export const apiFetch: typeof fetch = (input, init) => apiFetchWith(realDeps, input, init);
