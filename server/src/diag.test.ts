// Настоящая причина ошибок Gemini: разбор ответа Google, точный текст, запасная модель, /api/diag, логи.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import { classifyHttpError, errorDetail, type GeminiRequest, type GeminiResult } from './gemini.ts';
import { createRateLimiter } from './rate-limit.ts';

/** Как отвечает Google (тела ошибок — по формату Gemini API). */
const google = (status: number, gStatus: string, message: string, extra = '') =>
  JSON.stringify({ error: { code: status, status: gStatus, message, details: extra ? [{ quotaId: extra }] : [] } });

const LOCATION = google(400, 'FAILED_PRECONDITION', 'User location is not supported for the API use.');
const OVERLOADED = google(503, 'UNAVAILABLE', 'This model is currently experiencing high demand. Please try again later.');
const PER_DAY = google(429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota.', 'GenerateRequestsPerDayPerProjectPerModel-FreeTier');
const PER_MIN = google(429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota.', 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier');

describe('причина ошибки Gemini по ответу Google', () => {
  it('регион, дневной и поминутный лимит, перегрузка, модель, ключ', () => {
    assert.equal(classifyHttpError(400, LOCATION), 'LOCATION');
    assert.equal(classifyHttpError(429, PER_DAY), 'GOOGLE_LIMIT_DAY');
    assert.equal(classifyHttpError(429, PER_MIN), 'GOOGLE_LIMIT');
    assert.equal(classifyHttpError(503, OVERLOADED), 'OVERLOADED');
    assert.equal(classifyHttpError(404, google(404, 'NOT_FOUND', 'models/x is not found')), 'BAD_MODEL');
    assert.equal(classifyHttpError(400, google(400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.')), 'BAD_KEY');
  });

  it('подробности для лога: HTTP, статус Google, начало сообщения (до 150 знаков)', () => {
    assert.deepEqual(errorDetail(400, LOCATION), {
      httpStatus: 400,
      googleStatus: 'FAILED_PRECONDITION',
      message: 'User location is not supported for the API use.',
    });
    assert.equal(errorDetail(500, 'x'.repeat(400)).message.length, 150);
  });
});

describe('HTTP: точный текст ошибки, запасная модель, /api/diag', () => {
  const config: Config = {
    apiKey: 'KEY',
    model: 'main',
    fallbackModel: 'lite',
    port: 0,
    perMinute: 50,
    perDay: 500,
    accessCode: 'c0de',
  };
  /** Подменённый Google: ответ по имени модели. */
  type Answers = Record<string, GeminiResult>;
  async function withServer(
    answers: Answers,
    run: (url: string, calls: string[], logs: string[]) => Promise<void>,
    embed: GeminiResult | 'ok' = 'ok',
  ) {
    const calls: string[] = [];
    const logs: string[] = [];
    const s = createServer(
      createHandler({
        config,
        limiter: createRateLimiter(50, 500),
        photoLimiter: createRateLimiter(50, 500),
        cache: createCache(),
        overloadPauseMs: 0,
        callGemini: async (req: GeminiRequest) => {
          calls.push(req.model);
          return answers[req.model];
        },
        embedQuery: async () =>
          embed === 'ok'
            ? { ok: true, vector: [1] }
            : { ok: false, status: 400, body: LOCATION, detail: errorDetail(400, LOCATION) },
        log: (l) => logs.push(l),
      }),
    );
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    try {
      await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}`, calls, logs);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  }
  const fail = (code: Extract<GeminiResult, { ok: false }>['code'], body: string, status: number): GeminiResult => ({
    ok: false,
    code,
    detail: errorDetail(status, body),
  });
  const extract = (url: string) =>
    fetch(`${url}/api/extract`, {
      method: 'POST',
      headers: { 'X-Access-Code': 'c0de' },
      body: JSON.stringify({ imageBase64: 'A'.repeat(200), mimeType: 'image/jpeg', calcId: 'beam-udl', calcTitle: 'Балка', fields: [{ key: 'L', label: 'L', units: ['м'] }] }),
    });

  it('регион не поддерживается → текст про регион, а не «перегружен»; запасная модель не пробуется; причина в логе', async () => {
    await withServer({ main: fail('LOCATION', LOCATION, 400), lite: { ok: true, text: '{}' } }, async (url, calls, logs) => {
      const res = await extract(url);
      const body = (await res.json()) as { error: { code: string; message: string } };
      assert.equal(body.error.code, 'LOCATION');
      assert.match(body.error.message, /не обслуживает регион/);
      assert.deepEqual(calls, ['main']);
      assert.match(logs.join('\n'), /Gemini main: LOCATION — HTTP 400 FAILED_PRECONDITION «User location is not supported/);
    });
  });

  it('основная: дневной лимит → пробуем запасную; запасная ответила — успех; в логе обе', async () => {
    const ok: GeminiResult = { ok: true, text: JSON.stringify({ fields: [{ key: 'L', value: 6, unit: 'м', confidence: 'high' }] }) };
    await withServer({ main: fail('GOOGLE_LIMIT_DAY', PER_DAY, 429), lite: ok }, async (url, calls, logs) => {
      assert.equal((await extract(url)).status, 200);
      assert.deepEqual(calls, ['main', 'lite']);
      assert.match(logs.join('\n'), /Gemini main: GOOGLE_LIMIT_DAY — HTTP 429 RESOURCE_EXHAUSTED/);
      assert.match(logs.join('\n'), /пробую запасную модель lite/);
    });
  });

  it('обе перегружены → «перегружен» (и только тогда)', async () => {
    await withServer({ main: fail('OVERLOADED', OVERLOADED, 503), lite: fail('OVERLOADED', OVERLOADED, 503) }, async (url) => {
      const body = (await (await extract(url)).json()) as { error: { code: string; message: string } };
      assert.equal(body.error.code, 'OVERLOADED');
      assert.match(body.error.message, /перегружен/);
    });
  });

  it('/api/diag: без кода — 401; с кодом — ответ по каждой модели и эмбеддингам; вердикт про регион', async () => {
    await withServer(
      { main: fail('LOCATION', LOCATION, 400), lite: fail('LOCATION', LOCATION, 400) },
      async (url) => {
        assert.equal((await fetch(`${url}/api/diag`, { method: 'POST' })).status, 401);
        const res = await fetch(`${url}/api/diag`, { method: 'POST', headers: { 'X-Access-Code': 'c0de' } });
        assert.equal(res.status, 200);
        const body = (await res.json()) as { checks: { what: string; ok: boolean; code?: string; googleStatus?: string }[]; verdict: string };
        assert.deepEqual(
          body.checks.map((c) => [c.what, c.ok, c.code, c.googleStatus]),
          [
            ['основная модель', false, 'LOCATION', 'FAILED_PRECONDITION'],
            ['запасная модель', false, 'LOCATION', 'FAILED_PRECONDITION'],
            ['эмбеддинги (поиск по нормам)', false, 'LOCATION', 'FAILED_PRECONDITION'],
          ],
        );
        assert.match(body.verdict, /регион/);
      },
      { ok: false, code: 'LOCATION' },
    );
  });

  it('/api/diag: всё работает — «Все модели отвечают»; не чаще 3 раз в час', async () => {
    await withServer({ main: { ok: true, text: 'ок' }, lite: { ok: true, text: 'ок' } }, async (url) => {
      const diag = () => fetch(`${url}/api/diag`, { method: 'POST', headers: { 'X-Access-Code': 'c0de' } });
      const body = (await (await diag()).json()) as { verdict: string; checks: { ok: boolean }[] };
      assert.equal(body.verdict, 'Все модели отвечают.');
      assert.ok(body.checks.every((c) => c.ok));
      assert.equal((await diag()).status, 200);
      assert.equal((await diag()).status, 200);
      assert.equal((await diag()).status, 429);
    });
  });
});
