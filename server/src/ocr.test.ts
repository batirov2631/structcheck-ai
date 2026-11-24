// Тесты «Распознать текст» (/api/ocr). Gemini подменён — в интернет не ходим.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import { cleanOcrText, MAX_OCR_TEXT, NO_TEXT_MARK, OCR_PROMPT, parseOcrRequest } from './ocr.ts';
import { createRateLimiter } from './rate-limit.ts';

const IMAGE = 'QUJD'.repeat(100);
const request = { imageBase64: IMAGE, mimeType: 'image/jpeg' };

describe('распознавание текста: проверка запроса и ответа', () => {
  it('запрос: нужно фото JPEG/PNG в base64', () => {
    assert.equal(parseOcrRequest(request).ok, true);
    assert.equal(parseOcrRequest({ ...request, imageBase64: 'abc' }).ok, false);
    assert.equal(parseOcrRequest({ ...request, mimeType: 'image/gif' }).ok, false);
    assert.equal(parseOcrRequest({ ...request, imageBase64: '<script>'.repeat(20) }).ok, false);
    assert.equal(parseOcrRequest(null).ok, false);
  });

  it('инструкция: ничего не угадывать, неразборчивое помечать', () => {
    assert.match(OCR_PROMPT, /\[неразборчиво\]/);
    assert.match(OCR_PROMPT, /Ничего не угадывай/);
    assert.ok(OCR_PROMPT.includes(NO_TEXT_MARK));
  });

  it('ответ: снимаем ```, лишние пустые строки; «НЕТ ТЕКСТА» и пусто → null', () => {
    assert.equal(cleanOcrText('```\nСтрока 1\n\n\n\nСтрока 2\n```'), 'Строка 1\n\nСтрока 2');
    assert.equal(cleanOcrText('  НЕТ ТЕКСТА. '), null);
    assert.equal(cleanOcrText('   '), null);
    assert.equal(cleanOcrText('а'.repeat(MAX_OCR_TEXT + 100))?.length, MAX_OCR_TEXT);
  });
});

describe('HTTP /api/ocr (Gemini подменён)', () => {
  const config: Config = { apiKey: 'KEY', model: 'main', fallbackModel: '', port: 0, perMinute: 10, perDay: 100 };

  async function withServer(answer: GeminiResult, run: (url: string, calls: GeminiRequest[], logs: string[]) => Promise<void>) {
    const calls: GeminiRequest[] = [];
    const logs: string[] = [];
    const s = createServer(
      createHandler({
      overloadPauseMs: 0,
        config,
        limiter: createRateLimiter(10, 100),
        photoLimiter: createRateLimiter(2, 40),
        cache: createCache(),
        callGemini: async (req) => {
          calls.push(req);
          return answer;
        },
        log: (l) => logs.push(l),
      }),
    );
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    try {
      await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/ocr`, calls, logs);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  }

  const post = (url: string, b: unknown) => fetch(url, { method: 'POST', body: JSON.stringify(b) });

  it('успех: текст; фото ушло в Gemini, в логе нет ни фото, ни текста', async () => {
    await withServer({ ok: true, text: 'Лекция 5. Металлы' }, async (url, calls, logs) => {
      const res = await post(url, request);
      assert.equal(res.status, 200);
      assert.equal(((await res.json()) as { text: string }).text, 'Лекция 5. Металлы');
      assert.ok(JSON.stringify(calls[0].contents).includes(IMAGE));
      assert.equal(calls[0].generationConfig?.temperature, 0);
      assert.ok(!logs.join('').includes(IMAGE));
      assert.ok(!logs.join('').includes('Металлы'));
    });
  });

  it('на фото нет текста → 422', async () => {
    await withServer({ ok: true, text: NO_TEXT_MARK }, async (url) => {
      const res = await post(url, request);
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'NOTHING_FOUND');
    });
  });

  it('общий лимит фото с /api/extract: третье за минуту → 429', async () => {
    await withServer({ ok: true, text: 'Текст' }, async (url) => {
      assert.equal((await post(url, request)).status, 200);
      assert.equal((await post(url, request)).status, 200);
      assert.equal((await post(url, request)).status, 429);
    });
  });

  it('Gemini перегружен → 503 с понятным текстом', async () => {
    await withServer({ ok: false, code: 'OVERLOADED' }, async (url) => {
      const res = await post(url, request);
      assert.equal(res.status, 503);
      assert.match(((await res.json()) as { error: { message: string } }).error.message, /перегружен/);
    });
  });

  it('плохой запрос → 400, без обращения к Gemini', async () => {
    await withServer({ ok: true, text: 'x' }, async (url, calls) => {
      assert.equal((await post(url, { mimeType: 'image/jpeg' })).status, 400);
      assert.equal(calls.length, 0);
    });
  });
});
