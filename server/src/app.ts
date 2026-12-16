/**
 * Маршруты сервера:
 *   GET  /api/health  — сервер работает? какая модель? задан ли ключ?
 *   POST /api/chat    — вопрос → поиск по нормам (RAG) → ответ Gemini только по найденным фрагментам
 *                       + список источников (документ, пункт, текст фрагмента).
 *                       (mode: "general" — «Любой вопрос»: общий ответ без поиска, ссылки на нормы убираются; general.ts)
 *   POST /api/explain — результат проверки балки → объяснение ИИ по фрагментам норм (числа — только из результата).
 *   POST /api/extract — фото эскиза/условия → значения полей расчёта (JSON).
 *   POST /api/schedule — фото/скриншот или текст расписания → пары (JSON, проверенный кодом; schedule.ts).
 *   POST /api/ocr     — фото страницы → текст («Распознать текст» в «Фото в PDF»).
 *   POST /api/math-photo — фото выражения → текст выражения для калькулятора (ИИ не решает; math-photo.ts).
 *   POST /api/math-solve — распознанный пример → шаги и итог строго JSON (итог проверяет приложение; math-solve.ts).
 * Ответ при ошибке: { error: { code, message } }, message — по-русски для пользователя.
 * В лог пишем только метод, адрес, код ответа и время — без ключа, текстов вопросов и фото.
 * Фото нигде не сохраняется и не кэшируется.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';

import { clientIp, codeMatches, createHourlyLimiter, deviceId, isAllowedOrigin } from './access.ts';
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
import {
  buildExplainContents,
  buildExplainSystemPrompt,
  clauseRefs,
  clauseRefsInText,
  EXPLAIN_DISCLAIMER,
  fragmentsForRefs,
  MAX_EXPLAIN_BODY_BYTES,
  parseExplainRequest,
  unknownNumbers,
} from './explain.ts';
import {
  buildMathPhotoContents,
  MATH_PHOTO_GENERATION_CONFIG,
  MATH_PHOTO_SYSTEM_PROMPT,
  parseMathPhotoRequest,
  parseMathPhotoResponse,
} from './math-photo.ts';
import {
  buildMathSolveContents,
  MATH_SOLVE_GENERATION_CONFIG,
  MATH_SOLVE_SYSTEM_PROMPT,
  parseMathSolveRequest,
  parseMathSolveResponse,
} from './math-solve.ts';
import { buildOcrContents, cleanOcrText, OCR_GENERATION_CONFIG, OCR_SYSTEM_PROMPT, parseOcrRequest } from './ocr.ts';
import { classifyHttpError, type GeminiErrorCode, type GeminiRequest, type GeminiResult } from './gemini.ts';
import { documentTitle, searchNorms, type NormFragment, type NormsIndex } from './norms-index.ts';
import { buildGeneralSystemPrompt, finalizeGeneralAnswer } from './general.ts';
import { buildContents, buildSystemPrompt, ensureDisclaimer } from './prompt.ts';
import {
  buildRagContents,
  citedFragments,
  mergeByClause,
  relevantHits,
  createEmbedCache,
  isNotFound,
  MIN_SCORE,
  NOT_FOUND_ANSWER,
  sourceLabel,
  TOP_K,
  unknownClauses,
  type EmbedResult,
} from './rag.ts';
import { createRateLimiter, type RateLimiter } from './rate-limit.ts';
import { parseChatRequest, type ChatRequest } from './validate.ts';
import {
  buildScheduleContents,
  parseScheduleRequest,
  parseScheduleResponse,
  SCHEDULE_GENERATION_CONFIG,
  SCHEDULE_SYSTEM_PROMPT,
} from './schedule.ts';

export interface AppDeps {
  config: Config;
  /** Общий лимит запросов к Gemini (чат и фото). */
  limiter: RateLimiter;
  /** Отдельный лимит для фото — картинки тратят бесплатный лимит Google быстрее. */
  photoLimiter?: RateLimiter;
  cache: AnswerCache;
  callGemini: (req: GeminiRequest) => Promise<GeminiResult>;
  log?: (line: string) => void;
  /** Индекс норм (scripts/index-norms.mjs). Нет — ИИ-чат не отвечает (правило 3: только по найденному). */
  normsIndex?: NormsIndex | null;
  /** Вектор вопроса для поиска по нормам (Gemini embeddings). */
  embedQuery?: (question: string) => Promise<EmbedResult>;
  /** Порог близости фрагмента (для тестов). */
  minScore?: number;
  /** Часы для лимитов в час (для тестов). */
  now?: () => number;
  /** Пауза перед повтором при «перегружен» (для тестов — 0). */
  overloadPauseMs?: number;
}

/** Сколько фрагментов добавить по пунктам прикреплённого расчёта (к найденным по вопросу). */
const CALC_EXTRA_FRAGMENTS = 4;

export const NO_SEARCH_MESSAGE =
  'Поиск по нормам недоступен: на ноутбуке не собран индекс норм (npm run index:norms) или не задан GEMINI_EMBED_MODEL. ' +
  'Без найденного текста норм ИИ не отвечает, чтобы не выдумывать.';

export const EMBED_LIMIT_MESSAGE =
  'Поиск по нормам на сегодня исчерпан (бесплатный лимит Google). Снова можно после 13:00 по Алматы.';

/** Источник под ответом: документ, пункт и текст фрагмента. */
function toSource(index: NormsIndex, f: NormFragment) {
  return {
    label: sourceLabel(f),
    docId: f.docId,
    part: f.part,
    number: f.number,
    title: documentTitle(index, f.docId),
    clause: f.clause,
    edition: f.edition,
    page: f.page,
    text: f.text,
  };
}

const MAX_CHAT_BODY_BYTES = 32 * 1024;
const MAX_EXTRACT_BODY_BYTES = MAX_IMAGE_BASE64 + 64 * 1024;

/** Фото — не больше 2 в минуту и 40 в день. */
export const PHOTO_PER_MINUTE = 2;
export const PHOTO_PER_DAY = 40;

/** При каких ошибках основной модели пробуем запасную (ключ и фильтр от смены модели не исправятся). */
// Лимит (429) — у каждой модели свой бесплатный лимит, поэтому запасная может ответить.
const RETRY_WITH_FALLBACK: GeminiErrorCode[] = ['OVERLOADED', 'TIMEOUT', 'GOOGLE_ERROR', 'BAD_MODEL', 'EMPTY', 'GOOGLE_LIMIT', 'GOOGLE_LIMIT_DAY'];
/** Ответ по найденным фрагментам норм (5 × до 2500 знаков) Gemini пишет дольше: основную ждём 35 с, запасную — 40 с. */
const PRIMARY_TIMEOUT_WITH_FALLBACK_MS = 35_000;
const FALLBACK_TIMEOUT_MS = 40_000;
const SINGLE_TIMEOUT_MS = 70_000;
/** «Перегружен» (503) у обеих моделей: до 2 повторов с паузой 4 и 8 с, пока не прошло 20 с. */
const OVERLOAD_RETRIES = 2;
const OVERLOAD_PAUSE_MS = 4_000;
const OVERLOAD_RETRY_WINDOW_MS = 20_000;

const GEMINI_ERRORS: Record<GeminiErrorCode, { status: number; message: string }> = {
  BAD_KEY: { status: 502, message: 'Ключ Gemini не подходит. Проверьте GEMINI_API_KEY в server/.env и перезапустите сервер.' },
  BAD_MODEL: { status: 502, message: 'Модель Gemini не найдена. Проверьте GEMINI_MODEL в server/.env.' },
  GOOGLE_LIMIT: { status: 503, message: 'Исчерпан поминутный бесплатный лимит Google. Подождите минуту и спросите снова.' },
  GOOGLE_LIMIT_DAY: { status: 503, message: 'Исчерпан дневной бесплатный лимит Google. Снова можно завтра (после 13:00 по Алматы).' },
  LOCATION: {
    status: 503,
    message: 'Google не обслуживает регион, где работает сервер ИИ (ответ Gemini: «User location is not supported»). Сервер нужно перенести в другой регион.',
  },
  OVERLOADED: {
    status: 503,
    message: 'Gemini сейчас перегружен (на бесплатном тарифе так бывает). Попробуйте через минуту.',
  },
  BLOCKED: { status: 422, message: 'Gemini не стал отвечать на этот запрос (сработал фильтр).' },
  EMPTY: { status: 502, message: 'Gemini вернул пустой ответ. Попробуйте ещё раз.' },
  GOOGLE_ERROR: { status: 502, message: 'Ошибка на стороне Google. Попробуйте позже.' },
  NETWORK: { status: 502, message: 'Ноутбук не может связаться с Google. Проверьте интернет на ноутбуке.' },
  TIMEOUT: { status: 504, message: 'Gemini слишком долго отвечает (сервер не дождался ответа Google). Попробуйте ещё раз.' },
};

/** Эмбеддинг вопроса не пришёл за 20 с — это таймаут, а не «нет связи». */
export const EMBED_TIMEOUT_MESSAGE =
  'Поиск по нормам: Google слишком долго считает вопрос (сервер не дождался ответа). Попробуйте ещё раз.';

/** CORS-заголовки ставит route() по Origin запроса (res.setHeader) — writeHead их сохраняет. */
function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

/** Код ошибки ответа — для итоговой строки лога («→ 503 OVERLOADED»). */
const errorCodes = new WeakMap<ServerResponse, string>();

function sendError(res: ServerResponse, status: number, code: string, message: string, extra: object = {}) {
  errorCodes.set(res, code);
  send(res, status, { error: { code, message, ...extra } });
}

/** Этапы одного запроса в логе: «  #12 эмбеддинг вопроса: 412 мс». Текста вопроса и ключа тут нет. */
interface Trace {
  stage: (line: string) => void;
}

/** Время выполнения fn в мс. */
async function timed<T>(fn: () => Promise<T>): Promise<{ r: T; ms: number }> {
  const t0 = Date.now();
  const r = await fn();
  return { r, ms: Date.now() - t0 };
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
  const embedCache = createEmbedCache();
  const deviceLimiter = createHourlyLimiter(deps.config.aiPerHourDevice ?? 30, deps.now);
  const ipLimiter = createHourlyLimiter(deps.config.aiPerHourIp ?? 150, deps.now);
  /** Подбор кода доступа: не больше 20 попыток в час с одного IP. */
  const accessAttempts = createHourlyLimiter(20, deps.now);
  /** /api/diag тратит 2 запроса Gemini и 1 эмбеддинг — не чаще 3 раз в час с одного IP. */
  const diagLimiter = createHourlyLimiter(3, deps.now);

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

  /**
   * Основная модель; если она перегружена или молчит — сразу запасная. Если обе ответили «перегружены»
   * (503 приходит за 1–3 с) — ещё попытки с паузой: на бесплатном тарифе пики обычно короткие.
   */
  /**
   * В лог Render — что ответил Google (модель, код, статус Google, начало сообщения) и за сколько мс.
   * Для таймаута — сколько ждали. Ключа и вопроса тут нет.
   */
  function geminiLine(model: string, result: GeminiResult, ms?: number, note = ''): string {
    const time = ms === undefined ? '' : ` (${ms} мс${note})`;
    if (result.ok) return `Gemini ${model}: ok${time}`;
    const d = result.detail;
    const why = result.code === 'TIMEOUT' ? ' — сервер не дождался ответа Google' : '';
    return `Gemini ${model}: ${result.code}${why}${d ? ` — HTTP ${d.httpStatus} ${d.googleStatus} «${d.message}»` : ''}${time}`;
  }

  /**
   * Таймаут не прячем под «перегружен»: если хоть одна модель не ответила вовремя, повторов больше нет,
   * а при неудаче приложение получает TIMEOUT (504) со своим текстом.
   */
  async function callWithFallback(request: Omit<GeminiRequest, 'model' | 'timeoutMs'>, t: Trace) {
    const { fallbackModel } = deps.config;
    const started = Date.now();
    let usedModel = deps.config.model;
    let result: GeminiResult = { ok: false, code: 'OVERLOADED' };
    let sawTimeout = false;
    const call = async (model: string, timeoutMs: number, attempt: number, role: string) => {
      const { r, ms } = await timed(() => deps.callGemini({ ...request, model, timeoutMs }));
      t.stage(geminiLine(model, r, ms, `, ${role}, попытка ${attempt + 1}, ждём до ${timeoutMs / 1000} с`));
      if (!r.ok && r.code === 'TIMEOUT') sawTimeout = true;
      return r;
    };
    for (let attempt = 0; attempt <= OVERLOAD_RETRIES; attempt++) {
      if (attempt > 0) {
        // Повторяем, только пока укладываемся в ожидание приложения.
        if (Date.now() - started > OVERLOAD_RETRY_WINDOW_MS) break;
        const pause = (deps.overloadPauseMs ?? OVERLOAD_PAUSE_MS) * attempt;
        t.stage(`обе модели перегружены — пауза ${pause} мс перед повтором`);
        await new Promise((r) => setTimeout(r, pause));
      }
      usedModel = deps.config.model;
      result = await call(usedModel, fallbackModel ? PRIMARY_TIMEOUT_WITH_FALLBACK_MS : SINGLE_TIMEOUT_MS, attempt, 'основная');
      if (!result.ok && fallbackModel && RETRY_WITH_FALLBACK.includes(result.code)) {
        usedModel = fallbackModel;
        t.stage(`→ пробую запасную модель ${fallbackModel}`);
        result = await call(usedModel, FALLBACK_TIMEOUT_MS, attempt, 'запасная');
      }
      if (result.ok || result.code !== 'OVERLOADED' || sawTimeout) break;
    }
    if (!result.ok && sawTimeout && result.code === 'OVERLOADED') result = { ok: false, code: 'TIMEOUT' };
    t.stage(`Gemini всего: ${Date.now() - started} мс → ${result.ok ? `ok (${usedModel})` : result.code}`);
    return { result, usedModel };
  }

  async function handleChat(req: IncomingMessage, res: ServerResponse, t: Trace): Promise<number> {
    const b = await body(req, res, MAX_CHAT_BODY_BYTES);
    if (b === null) return res.statusCode;

    const parsed = parseChatRequest(b);
    if (!parsed.ok) {
      sendError(res, 400, 'BAD_REQUEST', parsed.message);
      return 400;
    }
    const { question, role, group, history, calcContext, mode } = parsed.value;
    if (mode === 'general') return handleGeneralChat(res, t, parsed.value);

    // Кэш — только для вопросов без истории: с историей ответ зависит от разговора.
    // С прикреплённым расчётом ответ зависит и от него — расчёт входит в ключ.
    const cacheText = calcContext ? `${question}\n#расчёт\n${calcContext}` : question;
    const key = history.length === 0 ? cacheKey(role, group, cacheText) : null;
    const cached = key ? deps.cache.get(key) : undefined;
    if (cached) {
      send(res, 200, { ...JSON.parse(cached), cached: true });
      return 200;
    }

    // Правило 3: без поиска по нормам не отвечаем.
    const index = deps.normsIndex;
    if (!index || !deps.embedQuery) {
      sendError(res, 503, 'NO_SEARCH', NO_SEARCH_MESSAGE);
      return 503;
    }

    const blocked = guard(res, [{ limiter: deps.limiter, what: 'вопросов' }]);
    if (blocked) return blocked;

    // 1. Вектор вопроса (одинаковый вопрос — из кэша, лимит Google не тратится).
    let vector = embedCache.get(question);
    if (vector) {
      t.stage('эмбеддинг вопроса: из кэша (0 мс)');
    } else {
      const { r: embedded, ms } = await timed(() => deps.embedQuery!(question));
      if (!embedded.ok) {
        const d = embedded.detail;
        if (embedded.timeout) {
          t.stage(`эмбеддинг вопроса: TIMEOUT — сервер не дождался ответа Google (${ms} мс)`);
          sendError(res, 504, 'EMBED_TIMEOUT', EMBED_TIMEOUT_MESSAGE);
          return 504;
        }
        t.stage(`эмбеддинг вопроса: HTTP ${embedded.status}${d ? ` ${d.googleStatus} «${d.message}»` : ''} (${ms} мс)`);
        const kind = embedded.status === 0 ? 'NETWORK' : classifyHttpError(embedded.status, embedded.body ?? '');
        if (kind === 'GOOGLE_LIMIT' || kind === 'GOOGLE_LIMIT_DAY') {
          sendError(res, 429, 'EMBED_LIMIT', EMBED_LIMIT_MESSAGE);
          return 429;
        }
        const passThrough: GeminiErrorCode[] = ['LOCATION', 'BAD_KEY', 'NETWORK', 'OVERLOADED'];
        const code: GeminiErrorCode = passThrough.includes(kind) ? kind : 'GOOGLE_ERROR';
        const e = GEMINI_ERRORS[code];
        sendError(res, e.status, code, e.message);
        return e.status;
      }
      t.stage(`эмбеддинг вопроса: ok (${ms} мс)`);
      vector = embedded.vector;
      embedCache.set(question, vector);
    }

    // 2. Ближайшие фрагменты. Ничего близкого — честно «нет», Gemini не спрашиваем.
    // Порог: не ниже MIN_SCORE и не намного хуже лучшего фрагмента (соседние темы других документов отсекаются).
    const searchStarted = Date.now();
    const fragments = relevantHits(searchNorms(index, vector, TOP_K, deps.minScore ?? MIN_SCORE)).map((h) => h.fragment);
    t.stage(`поиск по нормам: ${fragments.length} фрагм. (${Date.now() - searchStarted} мс)`);
    // С прикреплённым расчётом добавляем пункты из его хода расчёта (по номерам, без эмбеддингов).
    if (calcContext) {
      for (const f of fragmentsForRefs(index, clauseRefsInText(calcContext), 1, CALC_EXTRA_FRAGMENTS)) {
        if (!fragments.includes(f)) fragments.push(f);
      }
    }
    if (fragments.length === 0) {
      const payload = { answer: ensureDisclaimer(NOT_FOUND_ANSWER), sources: [], mode: 'norms', notFound: true };
      if (key) deps.cache.set(key, JSON.stringify(payload));
      send(res, 200, { ...payload, cached: false });
      return 200;
    }

    // 3. Ответ Gemini только по найденным фрагментам.
    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: buildSystemPrompt(role, group),
      contents: buildRagContents(history, question, fragments, calcContext),
      generationConfig: { temperature: 0.1 },
    }, t);
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }

    // Номер пункта не из фрагментов — ответ «придуман», не показываем.
    if (unknownClauses(result.text, fragments).length > 0) {
      sendError(res, 422, 'UNVERIFIED', 'ИИ сослался на пункт, которого нет в найденных фрагментах норм, — ответ скрыт. Переформулируйте вопрос.');
      return 422;
    }

    const notFound = isNotFound(result.text);
    const cited = citedFragments(result.text, fragments);
    // Источники — только пункты, на которые ответ сослался; повторы «документ + пункт» объединены.
    const sources = notFound ? [] : mergeByClause(cited).map((f) => toSource(index, f));
    const payload = { answer: ensureDisclaimer(result.text), sources, mode: 'norms', notFound };
    if (key) deps.cache.set(key, JSON.stringify(payload));
    send(res, 200, { ...payload, cached: false, model: usedModel });
    return 200;
  }

  /**
   * «Любой вопрос»: общий ответ Gemini без поиска по нормам (эмбеддинги не тратятся, индекс не нужен).
   * Ссылки на пункты и документы норм код заменяет на «проверьте в тексте нормы», последняя строка — GENERAL_FOOTER.
   * Код доступа и лимиты — те же, что у «По нормам» (publicGate + guard).
   */
  async function handleGeneralChat(res: ServerResponse, t: Trace, r: ChatRequest): Promise<number> {
    // Свой ключ кэша: тот же вопрос в «По нормам» и в «Любом вопросе» отвечается по-разному.
    const key = r.history.length === 0 ? cacheKey(`general-${r.role}`, r.group, r.question) : null;
    const cached = key ? deps.cache.get(key) : undefined;
    if (cached) {
      send(res, 200, { ...JSON.parse(cached), cached: true });
      return 200;
    }
    const blocked = guard(res, [{ limiter: deps.limiter, what: 'вопросов' }]);
    if (blocked) return blocked;

    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: buildGeneralSystemPrompt(r.role, r.group),
      contents: buildContents(r.history, r.question),
      generationConfig: { temperature: 0.4 },
    }, t);
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }
    const { answer, removed } = finalizeGeneralAnswer(result.text);
    if (removed > 0) t.stage(`общий ответ: убрано ссылок на нормы — ${removed}`);
    const payload = { answer, sources: [], mode: 'general', notFound: false };
    if (key) deps.cache.set(key, JSON.stringify(payload));
    send(res, 200, { ...payload, cached: false, model: usedModel });
    return 200;
  }

  /** «Объяснить с ИИ»: результат проверки → объяснение по фрагментам норм; числа — только из результата. */
  async function handleExplain(req: IncomingMessage, res: ServerResponse, t: Trace): Promise<number> {
    const b = await body(req, res, MAX_EXPLAIN_BODY_BYTES);
    if (b === null) return res.statusCode;
    const parsed = parseExplainRequest(b);
    if (!parsed.ok) {
      sendError(res, 400, 'BAD_REQUEST', parsed.message);
      return 400;
    }
    const r = parsed.value;
    const key = cacheKey(`explain-${r.role}`, r.group, JSON.stringify(r));
    const cached = deps.cache.get(key);
    if (cached) {
      send(res, 200, { ...JSON.parse(cached), cached: true });
      return 200;
    }

    const index = deps.normsIndex;
    if (!index) {
      sendError(res, 503, 'NO_SEARCH', NO_SEARCH_MESSAGE);
      return 503;
    }
    const blocked = guard(res, [{ limiter: deps.limiter, what: 'вопросов' }]);
    if (blocked) return blocked;

    // 1. Фрагменты по номерам пунктов из хода расчёта (эмбеддинги не нужны).
    let fragments = fragmentsForRefs(index, clauseRefs(r.steps));
    // 2. Таких пунктов в индексе нет — поиск по смыслу, как в чате.
    if (fragments.length === 0 && deps.embedQuery) {
      const query = `${r.title}. ${r.checks.map((c) => c.title).join(', ')}`;
      const { r: embedded, ms } = await timed(() => deps.embedQuery!(query));
      t.stage(`эмбеддинг запроса: ${embedded.ok ? 'ok' : embedded.timeout ? 'TIMEOUT' : `HTTP ${embedded.status}`} (${ms} мс)`);
      if (embedded.ok) {
        fragments = relevantHits(searchNorms(index, embedded.vector, TOP_K, deps.minScore ?? MIN_SCORE)).map((h) => h.fragment);
      }
    }
    if (fragments.length === 0) {
      sendError(res, 422, 'NO_FRAGMENTS', 'В индексе норм нет пунктов этого расчёта — объяснить по тексту норм нельзя. Запустите npm run index:norms.');
      return 422;
    }

    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: buildExplainSystemPrompt(r.role),
      contents: buildExplainContents(r, fragments),
      generationConfig: { temperature: 0.2 },
    }, t);
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }
    if (unknownClauses(result.text, fragments).length > 0) {
      sendError(res, 422, 'UNVERIFIED', 'ИИ сослался на пункт, которого нет в найденных фрагментах норм, — объяснение скрыто. Попробуйте ещё раз.');
      return 422;
    }
    const strange = unknownNumbers(result.text, r);
    if (strange.length > 0) {
      sendError(res, 422, 'UNVERIFIED_NUMBERS', 'ИИ назвал числа, которых нет в расчёте, — объяснение скрыто. Попробуйте ещё раз.', {
        numbers: strange.slice(0, 10),
      });
      return 422;
    }

    const sources = mergeByClause(citedFragments(result.text, fragments)).map((f) => toSource(index, f));
    const payload = { answer: result.text.trim(), disclaimer: EXPLAIN_DISCLAIMER, sources };
    deps.cache.set(key, JSON.stringify(payload));
    send(res, 200, { ...payload, cached: false, model: usedModel });
    return 200;
  }

  async function handleExtract(req: IncomingMessage, res: ServerResponse, t: Trace): Promise<number> {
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
    }, t);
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
    const found = Object.values(fields).filter((f) => f.value !== null || (f.text ?? null) !== null).length;
    if (found === 0) {
      sendError(res, 422, 'NOTHING_FOUND', 'На фото не нашлось значений для этого расчёта. Попробуйте другое фото.');
      return 422;
    }
    send(res, 200, { fields, model: usedModel });
    return 200;
  }

  /**
   * Импорт расписания: фото/скриншот или текст → пары (JSON, проверенный кодом). Фото и текст не сохраняются,
   * не кэшируются и не пишутся в лог. Лимиты: фото — как у распознавания балки, текст — общий лимит запросов.
   */
  async function handleSchedule(req: IncomingMessage, res: ServerResponse, t: Trace): Promise<number> {
    const b = await body(req, res, MAX_EXTRACT_BODY_BYTES);
    if (b === null) return res.statusCode;
    const parsed = parseScheduleRequest(b);
    if (!parsed.ok) {
      sendError(res, 400, 'BAD_REQUEST', parsed.message);
      return 400;
    }
    const blocked = guard(
      res,
      parsed.value.kind === 'image'
        ? [
            { limiter: photoLimiter, what: 'фото' },
            { limiter: deps.limiter, what: 'запросов' },
          ]
        : [{ limiter: deps.limiter, what: 'запросов' }],
    );
    if (blocked) return blocked;
    t.stage(`расписание: ${parsed.value.kind === 'image' ? 'фото' : 'текст'}`);

    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: SCHEDULE_SYSTEM_PROMPT,
      contents: buildScheduleContents(parsed.value),
      generationConfig: SCHEDULE_GENERATION_CONFIG,
    }, t);
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }
    const lessons = parseScheduleResponse(result.text);
    if (!lessons) {
      sendError(res, 422, 'UNREADABLE', 'Не удалось разобрать расписание. Попробуйте фото ровнее или вставьте текст.');
      return 422;
    }
    if (lessons.length === 0) {
      sendError(res, 422, 'NOTHING_FOUND', 'Расписание не найдено. Проверьте, что на фото или в тексте есть пары.');
      return 422;
    }
    t.stage(`расписание: пар — ${lessons.length}`);
    send(res, 200, { lessons, model: usedModel });
    return 200;
  }

  /** Калькулятор «С фото»: фото → {expression, type, readable}. Считает приложение, не ИИ. */
  async function handleMathPhoto(req: IncomingMessage, res: ServerResponse, t: Trace): Promise<number> {
    const b = await body(req, res, MAX_EXTRACT_BODY_BYTES);
    if (b === null) return res.statusCode;
    const parsed = parseMathPhotoRequest(b);
    if (!parsed.ok) {
      sendError(res, 400, 'BAD_REQUEST', parsed.message);
      return 400;
    }
    const blocked = guard(res, [
      { limiter: photoLimiter, what: 'фото' },
      { limiter: deps.limiter, what: 'запросов' },
    ]);
    if (blocked) return blocked;
    t.stage('калькулятор: фото');

    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: MATH_PHOTO_SYSTEM_PROMPT,
      contents: buildMathPhotoContents(parsed.value),
      generationConfig: MATH_PHOTO_GENERATION_CONFIG,
    }, t);
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }
    const math = parseMathPhotoResponse(result.text);
    if (!math) {
      sendError(res, 422, 'UNREADABLE', 'Не удалось распознать, сфотографируйте ближе.');
      return 422;
    }
    t.stage(`калькулятор: ${math.readable ? math.type : 'не читается'}`);
    send(res, 200, { ...math, model: usedModel });
    return 200;
  }

  /** «Решение по фото»: пример текстом → {steps, answer}. Итог проверяет приложение (код). */
  async function handleMathSolve(req: IncomingMessage, res: ServerResponse, t: Trace): Promise<number> {
    const b = await body(req, res, MAX_CHAT_BODY_BYTES);
    if (b === null) return res.statusCode;
    const parsed = parseMathSolveRequest(b);
    if (!parsed.ok) {
      sendError(res, 400, 'BAD_REQUEST', parsed.message);
      return 400;
    }
    const blocked = guard(res, [{ limiter: deps.limiter, what: 'вопросов' }]);
    if (blocked) return blocked;
    t.stage(`решение: ${parsed.value.type}`);

    const { result, usedModel } = await callWithFallback({
      apiKey: deps.config.apiKey,
      systemPrompt: MATH_SOLVE_SYSTEM_PROMPT,
      contents: buildMathSolveContents(parsed.value),
      generationConfig: MATH_SOLVE_GENERATION_CONFIG,
    }, t);
    if (!result.ok) {
      const e = GEMINI_ERRORS[result.code];
      sendError(res, e.status, result.code, e.message);
      return e.status;
    }
    const solution = parseMathSolveResponse(result.text);
    if (!solution) {
      sendError(res, 502, 'BAD_ANSWER', 'ИИ ответил не по форме. Попробуйте ещё раз.');
      return 502;
    }
    t.stage(`решение: шагов ${solution.steps.length}, итог ${solution.answer.kind}`);
    send(res, 200, { ...solution, model: usedModel });
    return 200;
  }

  async function handleOcr(req: IncomingMessage, res: ServerResponse, t: Trace): Promise<number> {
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
    }, t);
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

  /**
   * Публичный режим (задан ACCESS_CODE): код доступа и лимит в час на устройство и IP.
   * Возвращает код ответа, если запрос остановлен; null — можно дальше.
   */
  function publicGate(req: IncomingMessage, res: ServerResponse): number | null {
    const code = deps.config.accessCode ?? '';
    if (code === '') return null;
    const ip = clientIp(req);
    const given = req.headers['x-access-code'];
    if (!codeMatches(Array.isArray(given) ? given[0] : given, code)) {
      if (!accessAttempts.take(`a:${ip}`).ok) {
        sendError(res, 429, 'TOO_MANY_ATTEMPTS', 'Слишком много попыток с неверным кодом. Попробуйте через час.');
        return 429;
      }
      sendError(res, 401, 'ACCESS_CODE', 'Нужен код доступа к ИИ. Введите его в Профиле → «Код доступа». Расчёт и нормы работают без кода.');
      return 401;
    }
    const byDevice = deviceLimiter.take(`d:${deviceId(req) ?? ip}`);
    const byIp = byDevice.ok ? ipLimiter.take(`ip:${ip}`) : byDevice;
    const blocked = !byDevice.ok ? byDevice : !byIp.ok ? byIp : null;
    if (blocked && !blocked.ok) {
      sendError(
        res,
        429,
        'HOURLY_LIMIT',
        `Лимит ${deps.config.aiPerHourDevice ?? 30} запросов к ИИ в час исчерпан. Снова можно через ${waitText(blocked.retryAfterSec)}.`,
        { retryAfterSec: blocked.retryAfterSec },
      );
      return 429;
    }
    return null;
  }

  /**
   * Диагностика связи с Google (POST /api/diag, с кодом доступа): по одному крошечному запросу к основной
   * модели, запасной и модели эмбеддингов. Показывает код ответа Google — видно настоящую причину ошибок
   * («перегружен», лимит, регион, ключ, модель) и работает ли запасная модель.
   */
  async function handleDiag(req: IncomingMessage, res: ServerResponse): Promise<number> {
    const code = deps.config.accessCode ?? '';
    const given = req.headers['x-access-code'];
    if (code !== '' && !codeMatches(Array.isArray(given) ? given[0] : given, code)) {
      sendError(res, 401, 'ACCESS_CODE', 'Для диагностики нужен код доступа (заголовок X-Access-Code).');
      return 401;
    }
    const slot = diagLimiter.take(`diag:${clientIp(req)}`);
    if (!slot.ok) {
      sendError(res, 429, 'DIAG_LIMIT', `Диагностику можно запускать 3 раза в час. Снова через ${waitText(slot.retryAfterSec)}.`);
      return 429;
    }
    if (deps.config.apiKey === '') {
      send(res, 200, { hasKey: false, checks: [] });
      return 200;
    }
    const tiny = {
      apiKey: deps.config.apiKey,
      systemPrompt: 'Ответь одним словом.',
      contents: [{ role: 'user', parts: [{ text: 'Скажи: ок' }] }],
      generationConfig: { maxOutputTokens: 8, temperature: 0 },
      timeoutMs: 20_000,
    };
    const models = [
      { what: 'основная модель', model: deps.config.model },
      ...(deps.config.fallbackModel ? [{ what: 'запасная модель', model: deps.config.fallbackModel }] : []),
    ];
    const checks: Record<string, unknown>[] = await Promise.all(
      models.map(async ({ what, model }) => {
        const { r, ms } = await timed(() => deps.callGemini({ ...tiny, model }));
        log(`  ${geminiLine(model, r, ms)}`);
        return r.ok
          ? { what, model, ok: true, ms }
          : { what, model, ok: false, code: r.code, ...(r.detail ?? {}), ms };
      }),
    );
    if (deps.embedQuery) {
      const { r, ms } = await timed(() => deps.embedQuery!('проверка связи'));
      checks.push(
        r.ok
          ? { what: 'эмбеддинги (поиск по нормам)', ok: true, ms }
          : {
              what: 'эмбеддинги (поиск по нормам)',
              ok: false,
              code: r.status === 0 ? 'NETWORK' : classifyHttpError(r.status, r.body ?? ''),
              ...(r.detail ?? { httpStatus: r.status }),
              ms,
            },
      );
    }
    const location = checks.some((c) => c.code === 'LOCATION');
    const [primary, fallback] = checks;
    const someModelWorks = checks.slice(0, models.length).some((c) => c.ok);
    send(res, 200, {
      hasKey: true,
      server: process.env.RENDER ? 'Render' : 'ноутбук',
      checks,
      verdict: location
        ? 'Google не обслуживает регион сервера (LOCATION) — сервер нужно перенести в другой регион.'
        : checks.every((c) => c.ok)
          ? 'Все модели отвечают.'
          : !primary.ok && fallback?.ok
            ? `Основная модель не отвечает (${String(primary.code)}), запасная отвечает — ИИ работает через запасную.`
            : someModelWorks
              ? 'ИИ отвечает, но есть ошибки — смотрите code и message у каждой проверки.'
              : 'Ни одна модель не отвечает — смотрите code и message у каждой проверки.',
    });
    return 200;
  }

  /** «Проверить код» на экране кода доступа: Gemini не вызывается; подбор кода ограничен. */
  function handleAccessCheck(req: IncomingMessage, res: ServerResponse): number {
    const code = deps.config.accessCode ?? '';
    if (code === '') {
      send(res, 200, { ok: true, required: false });
      return 200;
    }
    const given = req.headers['x-access-code'];
    if (!codeMatches(Array.isArray(given) ? given[0] : given, code)) {
      const attempt = accessAttempts.take(`a:${clientIp(req)}`);
      if (!attempt.ok) {
        sendError(res, 429, 'TOO_MANY_ATTEMPTS', `Слишком много попыток. Снова можно через ${waitText(attempt.retryAfterSec)}.`, {
          retryAfterSec: attempt.retryAfterSec,
        });
        return 429;
      }
      sendError(res, 401, 'ACCESS_CODE', 'Код не подходит.');
      return 401;
    }
    send(res, 200, { ok: true, required: true });
    return 200;
  }

  async function route(req: IncomingMessage, res: ServerResponse, t: Trace): Promise<number> {
    const path = (req.url ?? '/').split('?')[0];

    // CORS: браузеру — только с разрешённых сайтов (веб-версия *.expo.app, localhost).
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!isAllowedOrigin(origin, deps.config.allowedOrigins)) {
      sendError(res, 403, 'ORIGIN', 'Этот сайт не может обращаться к серверу StructCheck AI.');
      return 403;
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Access-Code, X-Device-Id');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '600');
    }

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
        needsAccessCode: (deps.config.accessCode ?? '') !== '',
      });
      return 200;
    }

    if (path === '/api/access-check' && req.method === 'POST') return handleAccessCheck(req, res);
    if (path === '/api/diag' && req.method === 'POST') return handleDiag(req, res);

    if (
      path !== '/api/chat' &&
      path !== '/api/extract' &&
      path !== '/api/ocr' &&
      path !== '/api/explain' &&
      path !== '/api/schedule' &&
      path !== '/api/math-photo' &&
      path !== '/api/math-solve'
    ) {
      sendError(res, 404, 'NOT_FOUND', 'Нет такого адреса. Есть /api/health, /api/chat, /api/explain, /api/extract, /api/ocr, /api/schedule, /api/math-photo и /api/math-solve.');
      return 404;
    }
    if (req.method !== 'POST') {
      sendError(res, 405, 'METHOD', `Для ${path} нужен POST.`);
      return 405;
    }
    const gated = publicGate(req, res);
    if (gated !== null) return gated;
    if (path === '/api/chat') return handleChat(req, res, t);
    if (path === '/api/explain') return handleExplain(req, res, t);
    if (path === '/api/schedule') return handleSchedule(req, res, t);
    if (path === '/api/math-photo') return handleMathPhoto(req, res, t);
    if (path === '/api/math-solve') return handleMathSolve(req, res, t);
    return path === '/api/ocr' ? handleOcr(req, res, t) : handleExtract(req, res, t);
  }

  let requestNo = 0;
  return async function handler(req: IncomingMessage, res: ServerResponse) {
    const started = Date.now();
    const path = (req.url ?? '/').split('?')[0];
    const id = ++requestNo;
    // Номер запроса связывает строки этапов с итоговой строкой, если запросы идут одновременно.
    const t: Trace = { stage: (line) => log(`  #${id} ${line}`) };
    let status = 500;
    try {
      status = await route(req, res, t);
    } catch {
      if (!res.headersSent) sendError(res, 500, 'SERVER', 'Внутренняя ошибка сервера.');
    }
    const code = errorCodes.get(res);
    log(`${new Date().toLocaleTimeString('ru-RU')} ${req.method} ${path} #${id} → ${status}${code ? ` ${code}` : ''} (${Date.now() - started} мс)`);
  };
}
