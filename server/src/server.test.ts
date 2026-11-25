// Тесты сервера: node --test (встроен в Node). Настоящих запросов к Google здесь нет.
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { cacheKey, createCache } from './cache.ts';
import { loadConfig, type Config } from './config.ts';
import { callGemini, classifyHttpError, parseGeminiResponse, type GeminiRequest, type GeminiResult } from './gemini.ts';
import { buildContents, buildSystemPrompt, DISCLAIMER, ensureDisclaimer } from './prompt.ts';
import type { NormsIndex } from './norms-index.ts';
import { embedQuery, type EmbedResult } from './rag.ts';
import { createRateLimiter } from './rate-limit.ts';
import { MAX_HISTORY, parseChatRequest } from './validate.ts';

/** Индекс из одного фрагмента: старые тесты чата проверяют кэш, лимиты и ошибки — поиск находит его всегда. */
const TEST_INDEX: NormsIndex = {
  model: 'test-embed',
  dims: 3,
  built: '2026-11-24',
  documents: [{ docId: 'doc-a', number: 'СН РК 1.01-01-2011', title: 'Тест', fragments: 1 }],
  fragments: [{ docId: 'doc-a', number: 'СН РК 1.01-01-2011', part: 'main', edition: null, clause: '1.1', page: null, text: '1.1 Тестовый пункт.' }],
  vectors: new Float32Array([1, 0, 0]),
};
const testSearch = { normsIndex: TEST_INDEX, embedQuery: async () => ({ ok: true as const, vector: [1, 0, 0] }) };

describe('настройки .env', () => {
  it('модель берётся из GEMINI_MODEL, остальное — по умолчанию', () => {
    const r = loadConfig({ GEMINI_API_KEY: ' abc ', GEMINI_MODEL: 'gemini-3.8-flash' });
    assert.deepEqual(r, {
      ok: true,
      config: { apiKey: 'abc', model: 'gemini-3.8-flash', fallbackModel: '', port: 8787, perMinute: 5, perDay: 100, accessCode: '', aiPerHourDevice: 30, aiPerHourIp: 150, allowedOrigins: [] },
    });
  });

  it('запасная модель — из GEMINI_FALLBACK_MODEL; та же, что основная, — не считается', () => {
    const r = loadConfig({ GEMINI_MODEL: 'gemini-3.8-flash', GEMINI_FALLBACK_MODEL: 'gemini-3.5-flash-lite' });
    assert.equal((r as { config: Config }).config.fallbackModel, 'gemini-3.5-flash-lite');
    const same = loadConfig({ GEMINI_MODEL: 'm-1', GEMINI_FALLBACK_MODEL: 'm-1' });
    assert.equal((same as { config: Config }).config.fallbackModel, '');
  });

  it('без модели сервер не запускается и говорит почему', () => {
    const r = loadConfig({ GEMINI_API_KEY: 'abc' });
    assert.equal(r.ok, false);
    assert.match((r as { errors: string[] }).errors[0], /GEMINI_MODEL/);
  });

  it('пустой ключ — можно запуститься (приложение покажет «ключ не задан»)', () => {
    const r = loadConfig({ GEMINI_API_KEY: '', GEMINI_MODEL: 'm-1' });
    assert.equal(r.ok, true);
  });

  it('неправильные числа в лимитах и порте', () => {
    const r = loadConfig({ GEMINI_MODEL: 'm-1', PORT: 'abc', RATE_LIMIT_PER_MINUTE: '0', RATE_LIMIT_PER_DAY: '2.5' });
    assert.equal(r.ok, false);
    assert.equal((r as { errors: string[] }).errors.length, 3);
  });
});

describe('ограничение частоты', () => {
  it('5 в минуту: шестой запрос ждёт, через минуту снова можно', () => {
    const limiter = createRateLimiter(5, 100);
    const t0 = new Date(2026, 10, 21, 12, 0, 0).getTime();
    for (let i = 0; i < 5; i++) assert.deepEqual(limiter.take(t0 + i * 1000), { ok: true });
    const sixth = limiter.take(t0 + 10_000);
    assert.equal(sixth.ok, false);
    assert.equal((sixth as { reason: string }).reason, 'minute');
    assert.equal((sixth as { retryAfterSec: number }).retryAfterSec, 50); // первый был в t0, освободится в t0+60 с
    assert.deepEqual(limiter.take(t0 + 61_000), { ok: true });
  });

  it('дневной лимит сбрасывается в полночь', () => {
    const limiter = createRateLimiter(100, 2);
    const evening = new Date(2026, 10, 21, 23, 59, 0).getTime();
    limiter.take(evening);
    limiter.take(evening + 1000);
    const third = limiter.take(evening + 2000);
    assert.equal((third as { reason: string }).reason, 'day');
    assert.equal((third as { retryAfterSec: number }).retryAfterSec, 58);
    assert.deepEqual(limiter.take(new Date(2026, 10, 22, 0, 0, 1).getTime()), { ok: true });
  });
});

describe('кэш ответов', () => {
  it('живёт час, регистр и пробелы в вопросе не важны', () => {
    const cache = createCache(60 * 60 * 1000);
    cache.set(cacheKey('student', 'РПЗС', 'Что такое  СП РК?'), 'ответ', 0);
    assert.equal(cache.get(cacheKey('student', 'РПЗС', 'что такое сп рк?'), 1000), 'ответ');
    assert.equal(cache.get(cacheKey('specialist', 'РПЗС', 'что такое сп рк?'), 1000), undefined);
    assert.equal(cache.get(cacheKey('student', 'РПЗС', 'что такое сп рк?'), 60 * 60 * 1000 + 1), undefined);
  });

  it('старые записи вытесняются', () => {
    const cache = createCache(1e9, 2);
    cache.set('a', '1', 0);
    cache.set('b', '2', 0);
    cache.set('c', '3', 0);
    assert.equal(cache.get('a', 1), undefined);
    assert.equal(cache.get('c', 1), '3');
  });
});

describe('системный промпт', () => {
  const prompt = buildSystemPrompt('student', 'Школа строительства · РПЗС');

  it('по правилам CLAUDE.md: русский язык, нормы РК, только по фрагментам со ссылкой на пункт, «не уверен — скажи», предварительный ответ', () => {
    assert.match(prompt, /по-русски/);
    assert.match(prompt, /Республики Казахстан/);
    assert.match(prompt, /ТОЛЬКО по фрагментам норм/);
    assert.match(prompt, /\[СП РК EN 1993-1-1:2005\/2011, п\. 6\.2\.3\]/);
    assert.match(prompt, /не переписывай их/);
    assert.match(prompt, /не уверен/);
    assert.match(prompt, /Не выполняй инженерные расчёты/);
    assert.ok(prompt.includes(DISCLAIMER));
  });

  it('роль и группа попадают в промпт', () => {
    assert.match(prompt, /студент/);
    assert.match(prompt, /РПЗС/);
    assert.match(buildSystemPrompt('specialist', 'Кад'), /кратко и по делу/);
  });

  it('история → роли user/model, вопрос последним', () => {
    const contents = buildContents(
      [
        { role: 'user', text: 'Вопрос 1' },
        { role: 'assistant', text: 'Ответ 1' },
      ],
      'Вопрос 2',
    );
    assert.deepEqual(
      contents.map((c) => c.role),
      ['user', 'model', 'user'],
    );
    assert.equal(contents[2].parts[0].text, 'Вопрос 2');
  });

  it('предупреждение добавляется, если модель его забыла, и не дублируется', () => {
    assert.equal(ensureDisclaimer('Ответ.'), `Ответ.\n\n${DISCLAIMER}`);
    assert.equal(ensureDisclaimer(`Ответ.\n\n${DISCLAIMER}`), `Ответ.\n\n${DISCLAIMER}`);
  });
});

describe('ответ Gemini', () => {
  it('текст из candidates[0].content.parts', () => {
    assert.deepEqual(
      parseGeminiResponse({ candidates: [{ content: { parts: [{ text: 'При' }, { text: 'вет' }] }, finishReason: 'STOP' }] }),
      { ok: true, text: 'Привет' },
    );
  });

  it('вопрос заблокирован фильтром (promptFeedback.blockReason)', () => {
    assert.deepEqual(parseGeminiResponse({ promptFeedback: { blockReason: 'SAFETY' } }), { ok: false, code: 'BLOCKED' });
  });

  it('ответ заблокирован (finishReason SAFETY, без текста)', () => {
    assert.deepEqual(parseGeminiResponse({ candidates: [{ finishReason: 'SAFETY' }] }), { ok: false, code: 'BLOCKED' });
  });

  it('пустой ответ', () => {
    assert.deepEqual(parseGeminiResponse({ candidates: [] }), { ok: false, code: 'EMPTY' });
    assert.deepEqual(parseGeminiResponse(null), { ok: false, code: 'EMPTY' });
  });

  it('HTTP-ошибки', () => {
    assert.equal(classifyHttpError(429, ''), 'GOOGLE_LIMIT');
    assert.equal(classifyHttpError(503, '{"error":{"status":"UNAVAILABLE"}}'), 'OVERLOADED');
    assert.equal(classifyHttpError(403, ''), 'BAD_KEY');
    assert.equal(classifyHttpError(400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}'), 'BAD_KEY');
    assert.equal(classifyHttpError(404, ''), 'BAD_MODEL');
    assert.equal(classifyHttpError(500, ''), 'GOOGLE_ERROR');
  });

  it('ключ уходит заголовком x-goog-api-key, а не в адресе; модель — из настройки', async () => {
    let seenUrl = '';
    let seenHeaders: Record<string, string> = {};
    let seenBody: Record<string, unknown> = {};
    const fakeFetch = (async (url: string, init: RequestInit) => {
      seenUrl = url;
      seenHeaders = init.headers as Record<string, string>;
      seenBody = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }), { status: 200 });
    }) as typeof fetch;

    const r = await callGemini({ apiKey: 'SECRET', model: 'my-model', systemPrompt: 'S', contents: [], fetchFn: fakeFetch });
    assert.deepEqual(r, { ok: true, text: 'ok' });
    assert.equal(seenUrl, 'https://generativelanguage.googleapis.com/v1beta/models/my-model:generateContent');
    assert.ok(!seenUrl.includes('SECRET'));
    assert.equal(seenHeaders['x-goog-api-key'], 'SECRET');
    assert.deepEqual(seenBody.systemInstruction, { parts: [{ text: 'S' }] });
  });

  it('нет связи с Google → NETWORK', async () => {
    const failing = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    assert.deepEqual(await callGemini({ apiKey: 'k', model: 'm', systemPrompt: '', contents: [], fetchFn: failing }), {
      ok: false,
      code: 'NETWORK',
    });
  });
});

describe('проверка запроса /api/chat', () => {
  it('нормальный запрос; история обрезается до последних реплик', () => {
    const history = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `т${i}` }));
    const r = parseChatRequest({ question: '  Вопрос  ', role: 'student', group: 'РПЗС', history });
    assert.equal(r.ok, true);
    const v = (r as { value: { question: string; history: unknown[] } }).value;
    assert.equal(v.question, 'Вопрос');
    assert.equal(v.history.length, MAX_HISTORY);
  });

  it('пустой, слишком длинный вопрос, неизвестная роль', () => {
    assert.deepEqual(parseChatRequest({ question: ' ', role: 'student' }), { ok: false, message: 'Напишите вопрос' });
    assert.equal(parseChatRequest({ question: 'а'.repeat(1001), role: 'student' }).ok, false);
    assert.deepEqual(parseChatRequest({ question: 'в', role: 'teacher' }), { ok: false, message: 'Неизвестная роль' });
    assert.equal(parseChatRequest(null).ok, false);
  });
});

describe('HTTP-сервер (Gemini подменён)', () => {
  let server: Server;
  let base = '';
  let geminiCalls = 0;
  let nextResult: GeminiResult = { ok: true, text: 'Ответ модели.' };
  const config: Config = { apiKey: 'KEY', model: 'gemini-test', fallbackModel: '', port: 0, perMinute: 2, perDay: 100 };
  const logs: string[] = [];

  before(async () => {
    const handler = createHandler({
      overloadPauseMs: 0,
      ...testSearch,
      config,
      limiter: createRateLimiter(config.perMinute, config.perDay),
      cache: createCache(),
      callGemini: async (_req: GeminiRequest) => {
        geminiCalls += 1;
        return nextResult;
      },
      log: (line) => logs.push(line),
    });
    server = createServer(handler);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const chat = (body: unknown) =>
    fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  it('/api/health: работает, модель, ключ задан', async () => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, model: 'gemini-test', fallbackModel: null, hasKey: true, needsAccessCode: false });
  });

  it('ответ на вопрос + предупреждение; повтор того же вопроса — из кэша, без запроса к Gemini', async () => {
    const q = { question: 'Что такое СП РК?', role: 'student', group: 'РПЗС' };
    const first = await chat(q);
    assert.equal(first.status, 200);
    const body = (await first.json()) as { answer: string; cached: boolean };
    assert.equal(body.answer, `Ответ модели.\n\n${DISCLAIMER}`);
    assert.equal(body.cached, false);

    const second = (await (await chat(q)).json()) as { cached: boolean };
    assert.equal(second.cached, true);
    assert.equal(geminiCalls, 1);
  });

  it('лимит 2 в минуту: третий новый вопрос → 429 с понятным текстом', async () => {
    assert.equal((await chat({ question: 'Второй', role: 'student', group: 'РПЗС' })).status, 200);
    const third = await chat({ question: 'Третий', role: 'student', group: 'РПЗС' });
    assert.equal(third.status, 429);
    const body = (await third.json()) as { error: { code: string; message: string } };
    assert.equal(body.error.code, 'RATE_MINUTE');
    assert.match(body.error.message, /Подождите/);
  });

  it('ошибка Gemini → понятное сообщение', async () => {
    // Свежий сервер-обработчик не нужен: кэш и лимит проверены выше, проверяем перевод ошибки отдельно.
    const handler = createHandler({
      overloadPauseMs: 0,
      ...testSearch,
      config,
      limiter: createRateLimiter(10, 10),
      cache: createCache(),
      callGemini: async () => ({ ok: false, code: 'BAD_KEY' }),
      log: () => {},
    });
    const s = createServer(handler);
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    const res = await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/chat`, {
      method: 'POST',
      body: JSON.stringify({ question: 'в', role: 'student', group: '' }),
    });
    assert.equal(res.status, 502);
    assert.match(((await res.json()) as { error: { message: string } }).error.message, /Ключ Gemini не подходит/);
    await new Promise<void>((r) => s.close(() => r()));
  });

  it('ключ не задан → 503 NO_KEY, health показывает hasKey: false', async () => {
    const handler = createHandler({
      overloadPauseMs: 0,
      ...testSearch,
      config: { ...config, apiKey: '' },
      limiter: createRateLimiter(10, 10),
      cache: createCache(),
      callGemini: async () => nextResult,
      log: () => {},
    });
    const s = createServer(handler);
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    const b = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    assert.deepEqual(await (await fetch(`${b}/api/health`)).json(), {
      ok: true,
      model: 'gemini-test',
      fallbackModel: null,
      hasKey: false,
      needsAccessCode: false,
    });
    const res = await fetch(`${b}/api/chat`, { method: 'POST', body: JSON.stringify({ question: 'в', role: 'student' }) });
    assert.equal(res.status, 503);
    assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'NO_KEY');
    await new Promise<void>((r) => s.close(() => r()));
  });

  /** Отдельный сервер с запасной моделью; fake отвечает по названию модели. */
  async function withFallback(primary: GeminiResult, fallback: GeminiResult, embed?: () => Promise<EmbedResult>) {
    const calls: string[] = [];
    const logs: string[] = [];
    const handler = createHandler({
      overloadPauseMs: 0,
      ...testSearch,
      ...(embed ? { embedQuery: embed } : {}),
      config: { ...config, model: 'main', fallbackModel: 'lite' },
      limiter: createRateLimiter(10, 10),
      cache: createCache(),
      callGemini: async (req) => {
        calls.push(`${req.model}:${req.timeoutMs}`);
        return req.model === 'main' ? primary : fallback;
      },
      log: (l) => logs.push(l),
    });
    const s = createServer(handler);
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    const res = await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/chat`, {
      method: 'POST',
      body: JSON.stringify({ question: 'в', role: 'student', group: '' }),
    });
    const body = (await res.json()) as { answer?: string; model?: string; error?: { code: string } };
    await new Promise<void>((r) => s.close(() => r()));
    return { status: res.status, body, calls, logs };
  }

  it('основная модель перегружена (503) → отвечает запасная', async () => {
    const r = await withFallback({ ok: false, code: 'OVERLOADED' }, { ok: true, text: 'Привет' });
    assert.equal(r.status, 200);
    assert.equal(r.body.model, 'lite');
    assert.deepEqual(r.calls, ['main:35000', 'lite:40000']);
  });

  it('основная молчит (таймаут) → отвечает запасная', async () => {
    const r = await withFallback({ ok: false, code: 'TIMEOUT' }, { ok: true, text: 'Привет' });
    assert.equal(r.body.model, 'lite');
  });

  it('основная ответила — запасную не трогаем', async () => {
    const r = await withFallback({ ok: true, text: 'Привет' }, { ok: true, text: 'не должно' });
    assert.equal(r.body.model, 'main');
    assert.deepEqual(r.calls, ['main:35000']);
  });

  it('неверный ключ — запасная не поможет, сразу ошибка', async () => {
    const r = await withFallback({ ok: false, code: 'BAD_KEY' }, { ok: true, text: 'не должно' });
    assert.equal(r.status, 502);
    assert.equal(r.calls.length, 1);
  });

  it('обе перегружены → понятное «Gemini перегружен»', async () => {
    const r = await withFallback({ ok: false, code: 'OVERLOADED' }, { ok: false, code: 'OVERLOADED' });
    assert.equal(r.status, 503);
    assert.equal(r.body.error?.code, 'OVERLOADED');
  });

  it('основная не дождалась ответа (таймаут), запасная перегружена → TIMEOUT 504, а не «перегружен»; без повторов', async () => {
    const r = await withFallback({ ok: false, code: 'TIMEOUT' }, { ok: false, code: 'OVERLOADED' });
    assert.equal(r.status, 504);
    assert.equal(r.body.error?.code, 'TIMEOUT');
    assert.deepEqual(r.calls, ['main:35000', 'lite:40000']);
  });

  it('обе перегружены: 3 круга с паузами, в логе каждая попытка и пауза', async () => {
    const r = await withFallback({ ok: false, code: 'OVERLOADED' }, { ok: false, code: 'OVERLOADED' });
    assert.equal(r.calls.length, 6);
    const all = r.logs.join('\n');
    assert.match(all, /#1 Gemini main: OVERLOADED \(\d+ мс, основная, попытка 1, ждём до 35 с\)/);
    assert.match(all, /#1 Gemini lite: OVERLOADED \(\d+ мс, запасная, попытка 3, ждём до 40 с\)/);
    assert.match(all, /#1 обе модели перегружены — пауза 0 мс перед повтором/);
    assert.match(all, /#1 Gemini всего: \d+ мс → OVERLOADED/);
    assert.match(all, /POST \/api\/chat #1 → 503 OVERLOADED \(\d+ мс\)/);
  });

  it('в логе время этапов: эмбеддинг, поиск, модель; таймаут помечен отдельно', async () => {
    const ok = await withFallback({ ok: false, code: 'TIMEOUT' }, { ok: true, text: 'Привет' });
    const all = ok.logs.join('\n');
    assert.match(all, /#1 эмбеддинг вопроса: ok \(\d+ мс\)/);
    assert.match(all, /#1 поиск по нормам: \d+ фрагм\. \(\d+ мс\)/);
    assert.match(all, /#1 Gemini main: TIMEOUT — сервер не дождался ответа Google \(\d+ мс, основная/);
    assert.match(all, /#1 Gemini lite: ok \(\d+ мс, запасная/);
    assert.match(all, /POST \/api\/chat #1 → 200 \(/);
  });

  it('эмбеддинг вопроса не пришёл вовремя → 504 EMBED_TIMEOUT (а не «нет связи»), Gemini не спрашиваем', async () => {
    const r = await withFallback({ ok: true, text: 'не должно' }, { ok: true, text: 'не должно' }, async () => ({
      ok: false,
      status: 0,
      timeout: true,
    }));
    assert.equal(r.status, 504);
    assert.equal(r.body.error?.code, 'EMBED_TIMEOUT');
    assert.equal(r.calls.length, 0);
    assert.match(r.logs.join('\n'), /#1 эмбеддинг вопроса: TIMEOUT — сервер не дождался ответа Google/);
  });

  it('плохой запрос → 400; неизвестный адрес → 404', async () => {
    assert.equal((await chat({ question: '', role: 'student' })).status, 400);
    assert.equal((await fetch(`${base}/api/chat`, { method: 'POST', body: '{не json' })).status, 400);
    assert.equal((await fetch(`${base}/nope`)).status, 404);
  });

  it('в логах нет ключа и текста вопросов', () => {
    const all = logs.join('\n');
    assert.ok(logs.length > 0);
    assert.ok(!all.includes('KEY'));
    assert.ok(!all.includes('Что такое'));
    assert.match(all, /POST \/api\/chat #\d+ → 200 \(/);
  });
});

describe('эмбеддинг вопроса: таймаут отличаем от «нет связи»', () => {
  it('fetch прерван по времени (TimeoutError) → timeout: true', async () => {
    const slow = (async () => {
      throw Object.assign(new Error('timeout'), { name: 'TimeoutError' });
    }) as unknown as typeof fetch;
    assert.deepEqual(await embedQuery('k', 'm', 3, 'в', slow), { ok: false, status: 0, timeout: true });
  });
  it('сеть недоступна → без timeout', async () => {
    const down = (async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    assert.deepEqual(await embedQuery('k', 'm', 3, 'в', down), { ok: false, status: 0 });
  });
});
