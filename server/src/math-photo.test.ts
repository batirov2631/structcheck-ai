// Калькулятор «С фото»: проверка ответа модели кодом и HTTP с поддельным Gemini. Настоящих запросов к Google нет.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import { buildMathPhotoContents, MAX_MATH_EXPRESSION, parseMathPhotoRequest, parseMathPhotoResponse } from './math-photo.ts';
import { createRateLimiter } from './rate-limit.ts';

describe('калькулятор с фото: ответ модели', () => {
  it('выражение, уравнение, задача', () => {
    assert.deepEqual(parseMathPhotoResponse('{"expression":"2*(3+4)","type":"expression","readable":true}'), {
      expression: '2*(3+4)',
      type: 'expression',
      readable: true,
    });
    assert.equal(parseMathPhotoResponse('{"expression":"2x+3=7","type":"equation","readable":true}')?.type, 'equation');
    assert.equal(parseMathPhotoResponse('```json\n{"expression":"∫x dx","type":"other","readable":true}\n```')?.type, 'other');
  });

  it('не читается, пусто, слишком длинно — readable: false и пустое выражение', () => {
    assert.deepEqual(parseMathPhotoResponse('{"expression":"2+?","type":"expression","readable":false}'), {
      expression: '',
      type: 'expression',
      readable: false,
    });
    assert.equal(parseMathPhotoResponse('{"expression":"  ","type":"expression","readable":true}')?.readable, false);
    const long = 'x'.repeat(MAX_MATH_EXPRESSION + 1);
    assert.equal(parseMathPhotoResponse(JSON.stringify({ expression: long, type: 'other', readable: true }))?.readable, false);
  });

  it('неизвестный тип — «other» (не считаем калькулятором); не JSON — null', () => {
    assert.equal(parseMathPhotoResponse('{"expression":"1+1","type":"formula","readable":true}')?.type, 'other');
    assert.equal(parseMathPhotoResponse('Ответ: 42'), null);
    assert.equal(parseMathPhotoResponse('[1,2]')?.readable, false);
  });

  it('запрос: нужно фото JPEG или PNG', () => {
    assert.equal(parseMathPhotoRequest({}).ok, false);
    assert.equal(parseMathPhotoRequest({ imageBase64: 'A'.repeat(200), mimeType: 'image/gif' }).ok, false);
    assert.equal(parseMathPhotoRequest({ imageBase64: 'A'.repeat(200), mimeType: 'image/png' }).ok, true);
    const c = buildMathPhotoContents({ imageBase64: 'AAAA', mimeType: 'image/png' });
    assert.equal((c[0].parts[0] as { inlineData: { mimeType: string } }).inlineData.mimeType, 'image/png');
  });
});

async function withServer(
  opts: { answer: GeminiResult; config?: Partial<Config>; perMinute?: number; photoPerMinute?: number },
  run: (url: string, gemini: GeminiRequest[], logs: string[]) => Promise<void>,
) {
  const gemini: GeminiRequest[] = [];
  const logs: string[] = [];
  const config: Config = { apiKey: 'KEY', model: 'm', fallbackModel: '', port: 0, perMinute: 100, perDay: 1000, ...opts.config };
  const s = createServer(
    createHandler({
      config,
      limiter: createRateLimiter(opts.perMinute ?? 100, 1000),
      photoLimiter: createRateLimiter(opts.photoPerMinute ?? 100, 1000),
      cache: createCache(),
      callGemini: async (req) => {
        gemini.push(req);
        return opts.answer;
      },
      overloadPauseMs: 0,
      log: (line) => logs.push(line),
    }),
  );
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  try {
    await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}`, gemini, logs);
  } finally {
    await new Promise<void>((r) => s.close(() => r()));
  }
}

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${url}/api/math-photo`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

const PHOTO = { imageBase64: 'A'.repeat(200), mimeType: 'image/jpeg' };
const answer = (o: unknown): GeminiResult => ({ ok: true, text: JSON.stringify(o) });

describe('HTTP: /api/math-photo (Gemini подменён)', () => {
  it('фото → выражение; Gemini просят строго JSON', async () => {
    await withServer({ answer: answer({ expression: '12*(3+5)', type: 'expression', readable: true }) }, async (url, gemini) => {
      const res = await post(url, PHOTO);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { expression: string; type: string; readable: boolean };
      assert.equal(body.expression, '12*(3+5)');
      assert.equal(body.type, 'expression');
      assert.equal(body.readable, true);
      assert.equal(gemini[0].generationConfig?.responseMimeType, 'application/json');
      assert.match(gemini[0].systemPrompt ?? '', /НЕ решаешь/);
    });
  });

  it('не читается → 200 c readable: false; не JSON → 422', async () => {
    await withServer({ answer: answer({ expression: 'что-то', type: 'other', readable: false }) }, async (url) => {
      const body = (await (await post(url, PHOTO)).json()) as { readable: boolean; expression: string };
      assert.equal(body.readable, false);
      assert.equal(body.expression, '');
    });
    await withServer({ answer: { ok: true, text: 'Ответ: 96' } }, async (url) => {
      const res = await post(url, PHOTO);
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'UNREADABLE');
    });
  });

  it('код доступа: без кода — 401, Gemini не вызывается', async () => {
    await withServer({ answer: answer({ expression: '1+1', type: 'expression', readable: true }), config: { accessCode: 'c0de' } }, async (url, gemini) => {
      assert.equal((await post(url, PHOTO)).status, 401);
      assert.equal(gemini.length, 0);
      assert.equal((await post(url, PHOTO, { 'X-Access-Code': 'c0de' })).status, 200);
    });
  });

  it('лимит фото: 1 в минуту — второе фото → 429', async () => {
    await withServer({ answer: answer({ expression: '1+1', type: 'expression', readable: true }), photoPerMinute: 1 }, async (url) => {
      assert.equal((await post(url, PHOTO)).status, 200);
      assert.equal((await post(url, PHOTO)).status, 429);
    });
  });

  it('плохой запрос → 400; ошибка Gemini → понятное сообщение', async () => {
    await withServer({ answer: { ok: false, code: 'BAD_KEY' } }, async (url) => {
      assert.equal((await post(url, { text: 'х' })).status, 400);
      assert.equal((await post(url, PHOTO)).status, 502);
    });
  });

  it('фото, выражение и ключ не попадают в лог; ответ не кэшируется', async () => {
    await withServer({ answer: answer({ expression: '777*31', type: 'expression', readable: true }) }, async (url, gemini, logs) => {
      await post(url, PHOTO);
      await post(url, PHOTO);
      assert.equal(gemini.length, 2);
      const all = logs.join('\n');
      assert.ok(!all.includes('AAAA'));
      assert.ok(!all.includes('777*31'));
      assert.ok(!all.includes('KEY'));
      assert.match(all, /POST \/api\/math-photo #\d+ → 200/);
    });
  });
});
