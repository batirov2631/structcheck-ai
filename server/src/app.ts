/**
 * Маршруты сервера:
 *   GET  /api/health  — сервер работает? какая модель? задан ли ключ?
 *   POST /api/chat    — вопрос → ответ Gemini.
 *   POST /api/extract — фото эскиза/условия → значения полей расчёта (JSON).
 *   POST /api/ocr     — фото страницы → текст («Распознать текст» в «Фото в PDF»).
 * Ответ при ошибке: { error: { code, message } }, message — по-русски для пользователя.
 * В лог пишем только метод, адрес, код ответа и время — без ключа, текстов вопросов и фото.
 * Фото нигде не сохраняется и не кэшируется.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';

import { cacheKey, type AnswerCache } from './cache.ts';
import type { Config } from './config.ts';
import {
  buildExtractContents,
  EXTRACT_GENERATION_CONFIG,
  EXTRACT_SYSTEM_PROMPT,
  MAX_IMAGE_BASE64,
  parseExtractRequest,
  parseExtractResponse,
} from './extract.ts';
import { buildOcrContents, cleanOcrText, OCR_GENERATION_CONFIG, OCR_SYSTEM_PROMPT, parseOcrRequest } from './ocr.ts';
import type { GeminiErrorCode, GeminiRequest, GeminiResult } from './gemini.ts';
import { buildContents, buildSystemPrompt, ensureDisclaimer } from './prompt.ts';
import { createRateLimiter, type RateLimiter } from './rate-limit.ts';
import { parseChatRequest } from './validate.ts';

export interface AppDeps {
  config: Config;
  /** Общий лимит запросов к Gemini (чат и фото). */
  limiter: RateLimiter;
  /** Отдельный лимит для фото — картинки тратят бесплатный лимит Google быстрее. */
  photoLimiter?: RateLimiter;
  cache: AnswerCache;
  callGemini: (req: GeminiRequest) => Promise<GeminiResult>;
  log?: (line: string) => void;
}

const MAX_CHAT_BODY_BYTES = 32 * 1024;
const MAX_EXTRACT_BODY_BYTES = MAX_IMAGE_BASE64 + 64 * 1024;

/** Фото — не больше 2 в минуту и 40 в день. */
export const PHOTO_PER_MINUTE = 2;
export const PHOTO_PER_DAY = 40;

/** При каких ошибках основной модели пробуем запасную (ключ и фильтр от смены модели не исправятся). */
const RETRY_WITH_FALLBACK: GeminiErrorCode[] = ['OVERLOADED', 'TIMEOUT', 'GOOGLE_ERROR', 'BAD_MODEL', 'EMPTY'];
/** Если есть запасная модель, основную ждём недолго, чтобы общий ответ уложился в минуту. */
const PRIMARY_TIMEOUT_WITH_FALLBACK_MS = 20_000;
const FALLBACK_TIMEOUT_MS = 30_000;
const SINGLE_TIMEOUT_MS = 45_000;

const GEMINI_ERRORS: Record<GeminiErrorCode, { status: number; message: string }> = {
  BAD_KEY: { status: 502, message: 'Ключ Gemini не подходит. Проверьте GEMINI_API_KEY в server/.env и перезапустите сервер.' },
  BAD_MODEL: { status: 502, message: 'Модель Gemini не найдена. Проверьте GEMINI_MODEL в server/.env.' },
  GOOGLE_LIMIT: { status: 503, message: 'Исчерпан бесплатный лимит Google. Подождите немного или попробуйте завтра.' },
  OVERLOADED: {
    status: 503,
    message: 'Gemini сейчас перегружен (на бесплатном тарифе так бывает). Попробуйте через минуту.',
  },
  BLOCKED: { status: 422, message: 'Gemini не стал отвечать на этот запрос (сработал фильтр).' },
  EMPTY: { status: 502, message: 'Gemini вернул пустой ответ. Попробуйте ещё раз.' },
  GOOGLE_ERROR: { status: 502, message: 'Ошибка на стороне Google. Попробуйте позже.' },
  NETWORK: { status: 502, message: 'Ноутбук не может связаться с Google. Проверьте интернет на ноутбуке.' },
  TIMEOUT: { status: 504, message: 'Gemini слишком долго отвечает. Попробуйте ещё раз.' },
};

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

function sendError(res: ServerResponse, status: number, code: string, message: string, extra: object = {}) {
  send(res, status, { error: { code, message, ...extra } });
}

async function readJson(req: IncomingMessage, maxBytes: number): Promise<unknown | 'too-large' | 'bad-json'> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > maxBytes) return 'too-large';
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return 'bad-json';
  }
}

function waitText(seconds: number): string {
  if (seconds < 60) return `${seconds} с`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} мин`;
  return `${Math.ceil(minutes / 60)} ч`;
}

export function createHandler(deps: AppDeps) {
  const log = deps.log ?? ((line: string) => console.log(line));
  const photoLimiter = deps.photoLimiter ?? createRateLimiter(PHOTO_PER_MINUTE, PHOTO_PER_DAY);

  /** Прочитать тело; при ошибке — сразу ответить. null → ответ уже отправлен. */
  async function body(req: IncomingMessage, res: ServerResponse, maxBytes: number): Promise<unknown | null> {
    const b = await readJson(req, maxBytes);
    if (b === 'too-large') {
      sendError(res, 413, 'TOO_LARGE', 'Слишком большой запрос.');
      return null;
    }
    if (b === 'bad-json') {
      sendError(res, 400, 'BAD_REQUEST', 'Запрос не в формате JSON.');
      return null;
    }
    return b;
  }

  /** Ключ есть и лимиты не исчерпаны? Иначе — ответ с понятной ошибкой, возвращает код. */
  function guard(res: ServerResponse, limiters: { limiter: RateLimiter; what: string }[]): number | null {
    if (deps.config.apiKey === '') {
      sendError(res, 503, 'NO_KEY', 'Ключ Gemini не задан. Впишите GEMINI_API_KEY в server/.env и перезапустите сервер.');
      return 503;
    }
    for (const { limiter, what } of limiters) {
      const rate = limiter.take();
      if (!rate.ok) {
        const message =
          rate.reason === 'minute'
            ? `Слишком часто. Подождите ${waitText(rate.retryAfterSec)} — так мы бережём бесплатный лимит.`
            : `Дневной лимит (${what}) исчерпан. Снова можно через ${waitText(rate.retryAfterSec)}.`;
        sendError(res, 429, rate.reason === 'minute' ? 'RATE_MINUTE' : 'RATE_DAY', message, {
          retryAfterSec: rate.retryAfterSec,
        });
        return 429;
      }
    }
    return null;
  }

  /** Основная модель; если она перегружена или молчит — сразу запасная. */
  async function callWithFallback(request: Omit<GeminiRequest, 'model' | 'timeoutMs'>) {
    const { fallbackModel } = deps.config;
    let usedModel = deps.config.model;
    let result = await deps.callGemini({
      ...request,
      model: usedModel,
      timeoutMs: fallbackModel ? PRIMARY_TIMEOUT_WITH_FALLBACK_MS : SINGLE_TIMEOUT_MS,
    });
    if (!result.ok && fallbackModel && RETRY_WITH_FALLBACK.includes(result.code)) {
      usedModel = fallbackModel;
      result = await deps.callGemini({ ...request, model: usedModel, timeoutMs: FALLBACK_TIMEOUT_MS });
    }
    return { result, usedModel };
  }

  async function handleChat(req: IncomingMessage, res: ServerResponse): Promise<number> {
    const b = await body(req, res, MAX_CHAT_BODY_BYTES);
    if (b === null) return res.statusCode;

    const parsed = parseChatRequest(b);
    if (!parsed.ok) {
      sendError(res, 400, 'BAD_REQUEST', parsed.message);
      return 400;
    }
    const { question, role, group, history } = parsed.value;

    // Кэш — только для вопросов без истории: с историей ответ зависит от разговора.
    const key = history.length === 0 ? cacheKey(role, group, question) : null;
    const cached = key ? deps.cache.get(key) : undefined;
    if (cached) {
      send(res, 200, { answer: cached, cached: true });
      return 200;
    }

    const blocked = guard(res, [{ limiter: deps.limiter, what: 'вопросов' }]);
    if (blocked) return blocked;

    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: buildSystemPrompt(role, group),
      contents: buildContents(history, question),
    });
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }

    const answer = ensureDisclaimer(result.text);
    if (key) deps.cache.set(key, answer);
    send(res, 200, { answer, cached: false, model: usedModel });
    return 200;
  }

  async function handleExtract(req: IncomingMessage, res: ServerResponse): Promise<number> {
    const b = await body(req, res, MAX_EXTRACT_BODY_BYTES);
    if (b === null) return res.statusCode;

    const parsed = parseExtractRequest(b);
    if (!parsed.ok) {
      sendError(res, 400, 'BAD_REQUEST', parsed.message);
      return 400;
    }

    const blocked = guard(res, [
      { limiter: photoLimiter, what: 'фото' },
      { limiter: deps.limiter, what: 'запросов' },
    ]);
    if (blocked) return blocked;

    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: EXTRACT_SYSTEM_PROMPT,
      contents: buildExtractContents(parsed.value),
      generationConfig: EXTRACT_GENERATION_CONFIG,
    });
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }

    const fields = parseExtractResponse(result.text, parsed.value.fields);
    if (!fields) {
      sendError(res, 422, 'UNREADABLE', 'Не удалось распознать данные на фото. Сфотографируйте ближе и ровнее.');
      return 422;
    }
    const found = Object.values(fields).filter((f) => f.value !== null).length;
    if (found === 0) {
      sendError(res, 422, 'NOTHING_FOUND', 'На фото не нашлось значений для этого расчёта. Попробуйте другое фото.');
      return 422;
    }
    send(res, 200, { fields, model: usedModel });
    return 200;
  }

  async function handleOcr(req: IncomingMessage, res: ServerResponse): Promise<number> {
    const b = await body(req, res, MAX_EXTRACT_BODY_BYTES);
    if (b === null) return res.statusCode;

    const parsed = parseOcrRequest(b);
    if (!parsed.ok) {
      sendError(res, 400, 'BAD_REQUEST', parsed.message);
      return 400;
    }

    const blocked = guard(res, [
      { limiter: photoLimiter, what: 'фото' },
      { limiter: deps.limiter, what: 'запросов' },
    ]);
    if (blocked) return blocked;

    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: OCR_SYSTEM_PROMPT,
      contents: buildOcrContents(parsed.value),
      generationConfig: OCR_GENERATION_CONFIG,
    });
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }

    const text = cleanOcrText(result.text);
    if (text === null) {
      sendError(res, 422, 'NOTHING_FOUND', 'На фото не нашлось текста. Сфотографируйте ближе и ровнее.');
      return 422;
    }
    send(res, 200, { text, model: usedModel });
    return 200;
  }

  async function route(req: IncomingMessage, res: ServerResponse): Promise<number> {
    const path = (req.url ?? '/').split('?')[0];

    if (req.method === 'OPTIONS') {
      send(res, 204, {});
      return 204;
    }

    if (req.method === 'GET' && path === '/api/health') {
      send(res, 200, {
        ok: true,
        model: deps.config.model,
        fallbackModel: deps.config.fallbackModel || null,
        hasKey: deps.config.apiKey !== '',
      });
      return 200;
    }

    if (path !== '/api/chat' && path !== '/api/extract' && path !== '/api/ocr') {
      sendError(res, 404, 'NOT_FOUND', 'Нет такого адреса. Есть /api/health, /api/chat, /api/extract и /api/ocr.');
      return 404;
    }
    if (req.method !== 'POST') {
      sendError(res, 405, 'METHOD', `Для ${path} нужен POST.`);
      return 405;
    }
    if (path === '/api/chat') return handleChat(req, res);
    return path === '/api/ocr' ? handleOcr(req, res) : handleExtract(req, res);
  }

  return async function handler(req: IncomingMessage, res: ServerResponse) {
    const started = Date.now();
    const path = (req.url ?? '/').split('?')[0];
    let status = 500;
    try {
      status = await route(req, res);
    } catch {
      if (!res.headersSent) sendError(res, 500, 'SERVER', 'Внутренняя ошибка сервера.');
    }
    log(`${new Date().toLocaleTimeString('ru-RU')} ${req.method} ${path} → ${status} (${Date.now() - started} мс)`);
  };
}
