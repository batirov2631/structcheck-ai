/**
 * Запрос к Gemini API (generateContent) и разбор ответа.
 * Ключ передаётся заголовком x-goog-api-key — так он не попадает в адрес и логи.
 * fetch передаётся параметром, чтобы в тестах не ходить в интернет.
 */

export type GeminiErrorCode =
  | 'BAD_KEY'
  | 'BAD_MODEL'
  | 'GOOGLE_LIMIT'
  /** Дневной бесплатный лимит модели исчерпан (до следующих суток по времени Google). */
  | 'GOOGLE_LIMIT_DAY'
  /** Google не обслуживает регион, откуда пришёл запрос (FAILED_PRECONDITION «User location is not supported»). */
  | 'LOCATION'
  | 'OVERLOADED'
  | 'BLOCKED'
  | 'EMPTY'
  | 'GOOGLE_ERROR'
  | 'NETWORK'
  | 'TIMEOUT';

/** Что ответил Google — для логов сервера и /api/diag (без ключа и без текста вопроса). */
export interface GeminiErrorDetail {
  httpStatus: number;
  /** error.status Google: UNAVAILABLE, RESOURCE_EXHAUSTED, FAILED_PRECONDITION… */
  googleStatus: string;
  /** Начало error.message Google (до 150 знаков). */
  message: string;
}

export type GeminiResult = { ok: true; text: string } | { ok: false; code: GeminiErrorCode; detail?: GeminiErrorDetail };

/** Тело ошибки Google → коротко: статус и начало сообщения. */
export function errorDetail(httpStatus: number, body: string): GeminiErrorDetail {
  let googleStatus = '';
  let message = '';
  try {
    const e = (JSON.parse(body) as { error?: { status?: unknown; message?: unknown } }).error;
    googleStatus = typeof e?.status === 'string' ? e.status : '';
    message = typeof e?.message === 'string' ? e.message : '';
  } catch {
    message = body;
  }
  return { httpStatus, googleStatus, message: message.replace(/\s+/g, ' ').trim().slice(0, 150) };
}

export interface GeminiRequest {
  apiKey: string;
  model: string;
  systemPrompt: string;
  contents: unknown[];
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  /** Дополнительные настройки ответа (например, JSON по схеме для распознавания фото). */
  generationConfig?: Record<string, unknown>;
}

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Разбор успешного (HTTP 200) ответа generateContent. */
export function parseGeminiResponse(data: unknown): GeminiResult {
  const d = data as {
    promptFeedback?: { blockReason?: string };
    candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
  };
  if (d?.promptFeedback?.blockReason) return { ok: false, code: 'BLOCKED' };
  const candidate = d?.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();
  if (text !== '') return { ok: true, text };
  const reason = candidate?.finishReason ?? '';
  if (['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'RECITATION'].includes(reason)) {
    return { ok: false, code: 'BLOCKED' };
  }
  return { ok: false, code: 'EMPTY' };
}

/** HTTP-ошибка Gemini → наш код. */
export function classifyHttpError(status: number, body: string): GeminiErrorCode {
  // Регион: «User location is not supported for the API use» (400 FAILED_PRECONDITION).
  if (/location is not supported/i.test(body)) return 'LOCATION';
  // Дневная квота бесплатного тарифа: в деталях 429 — quotaId «…PerDay…».
  if (status === 429 && /PerDay/i.test(body)) return 'GOOGLE_LIMIT_DAY';
  if (status === 429) return 'GOOGLE_LIMIT';
  // 503 UNAVAILABLE: «This model is currently experiencing high demand» — модель перегружена.
  if (status === 503) return 'OVERLOADED';
  if (status === 401 || status === 403) return 'BAD_KEY';
  if (status === 400 && /API_KEY_INVALID|API key not valid/i.test(body)) return 'BAD_KEY';
  if (status === 404) return 'BAD_MODEL';
  return 'GOOGLE_ERROR';
}

export async function callGemini(req: GeminiRequest): Promise<GeminiResult> {
  const fetchFn = req.fetchFn ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 30_000);
  try {
    const res = await fetchFn(`${BASE}/${encodeURIComponent(req.model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': req.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.systemPrompt }] },
        contents: req.contents,
        generationConfig: { maxOutputTokens: 1024, ...req.generationConfig },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, code: classifyHttpError(res.status, body), detail: errorDetail(res.status, body) };
    }
    return parseGeminiResponse(await res.json());
  } catch (e) {
    return { ok: false, code: (e as Error)?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK' };
  } finally {
    clearTimeout(timer);
  }
}
