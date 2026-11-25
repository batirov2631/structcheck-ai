// Публичный режим (Render): CORS, код доступа, лимит в час. Gemini подменён.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { codeMatches, createHourlyLimiter, isAllowedOrigin } from './access.ts';
import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import { loadConfig } from './config.ts';
import { createRateLimiter } from './rate-limit.ts';

describe('доступ: чистые функции', () => {
  it('CORS: *.expo.app, localhost и без Origin — да; чужой сайт и http://*.expo.app — нет', () => {
    assert.equal(isAllowedOrigin(undefined), true); // Expo Go на телефоне, curl
    assert.equal(isAllowedOrigin('https://structcheck.expo.app'), true);
    assert.equal(isAllowedOrigin('https://structcheck--abc123.expo.app'), true);
    assert.equal(isAllowedOrigin('http://localhost:8081'), true);
    assert.equal(isAllowedOrigin('https://evil.example.com'), false);
    assert.equal(isAllowedOrigin('http://structcheck.expo.app'), false);
    assert.equal(isAllowedOrigin('https://structcheck.expo.app.evil.com'), false);
    assert.equal(isAllowedOrigin('https://my.site', ['https://my.site']), true);
  });

  it('код доступа: совпадает с учётом пробелов по краям; пустой и чужой — нет', () => {
    assert.equal(codeMatches(' kazgasa-2026 ', 'kazgasa-2026'), true);
    assert.equal(codeMatches('kazgasa', 'kazgasa-2026'), false);
    assert.equal(codeMatches(undefined, 'kazgasa-2026'), false);
  });

  it('лимит в час: 30 — можно, 31-й — нет; через час снова можно', () => {
    let t = 0;
    const lim = createHourlyLimiter(30, () => t);
    for (let i = 0; i < 30; i++) assert.equal(lim.take('dev-1').ok, true);
    const blocked = lim.take('dev-1');
    assert.equal(blocked.ok, false);
    assert.ok(!blocked.ok && blocked.retryAfterSec === 3600);
    assert.equal(lim.take('dev-2').ok, true); // другое устройство — свой счёт
    t = 60 * 60 * 1000;
    assert.equal(lim.take('dev-1').ok, true);
  });

  it('настройки: ACCESS_CODE, лимиты, ALLOWED_ORIGINS (кривые адреса отброшены)', () => {
    const r = loadConfig({ GEMINI_MODEL: 'm', ACCESS_CODE: ' code ', AI_PER_HOUR_DEVICE: '10', ALLOWED_ORIGINS: 'https://a.kz, bad, http://b.kz/x' });
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.equal(r.config.accessCode, 'code');
    assert.equal(r.config.aiPerHourDevice, 10);
    assert.deepEqual(r.config.allowedOrigins, ['https://a.kz']);
  });
});

describe('доступ: HTTP (публичный режим)', () => {
  const base: Config = { apiKey: 'KEY', model: 'main', fallbackModel: '', port: 0, perMinute: 100, perDay: 1000 };

  async function withServer(config: Config, run: (url: string, gemini: { n: number }, clock: { t: number }) => Promise<void>) {
    const gemini = { n: 0 };
    const clock = { t: 0 };
    const s = createServer(
      createHandler({
        config,
        limiter: createRateLimiter(100, 1000),
        photoLimiter: createRateLimiter(100, 1000),
        cache: createCache(),
        callGemini: async () => {
          gemini.n++;
          return { ok: true, text: '{"fields":[{"key":"L","value":6,"unit":"м","confidence":"high"}]}' };
        },
        now: () => clock.t,
        overloadPauseMs: 0,
        log: () => {},
      }),
    );
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    try {
      await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}`, gemini, clock);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  }

  const extractBody = JSON.stringify({
    imageBase64: 'A'.repeat(200),
    mimeType: 'image/jpeg',
    calcId: 'beam-udl',
    calcTitle: 'Балка',
    fields: [{ key: 'L', label: 'Пролёт', units: ['м'] }],
  });
  const ai = (url: string, headers: Record<string, string> = {}) =>
    fetch(`${url}/api/extract`, { method: 'POST', body: extractBody, headers: { 'Content-Type': 'application/json', ...headers } });

  it('CORS: ответ веб-версии с её Origin; чужой сайт — 403; preflight разрешает X-Access-Code и X-Device-Id', async () => {
    await withServer(base, async (url) => {
      const ok = await fetch(`${url}/api/health`, { headers: { Origin: 'https://structcheck.expo.app' } });
      assert.equal(ok.headers.get('access-control-allow-origin'), 'https://structcheck.expo.app');
      const evil = await fetch(`${url}/api/health`, { headers: { Origin: 'https://evil.example.com' } });
      assert.equal(evil.status, 403);
      assert.equal(evil.headers.get('access-control-allow-origin'), null);
      const pre = await fetch(`${url}/api/chat`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:8081' } });
      assert.equal(pre.status, 204);
      assert.match(pre.headers.get('access-control-allow-headers') ?? '', /X-Access-Code.*X-Device-Id/);
      const noOrigin = await fetch(`${url}/api/health`);
      assert.equal(noOrigin.headers.get('access-control-allow-origin'), null); // Expo Go: CORS не нужен
    });
  });

  it('без ACCESS_CODE (ноутбук) — ИИ без кода, health: needsAccessCode false', async () => {
    await withServer(base, async (url) => {
      assert.equal((await ai(url)).status, 200);
      assert.equal(((await (await fetch(`${url}/api/health`)).json()) as { needsAccessCode: boolean }).needsAccessCode, false);
    });
  });

  it('с ACCESS_CODE: без кода и с неверным — 401, Gemini не вызывается; с кодом — 200', async () => {
    await withServer({ ...base, accessCode: 'kazgasa-2026' }, async (url, gemini) => {
      const none = await ai(url);
      assert.equal(none.status, 401);
      assert.equal(((await none.json()) as { error: { code: string } }).error.code, 'ACCESS_CODE');
      assert.equal((await ai(url, { 'X-Access-Code': 'wrong' })).status, 401);
      assert.equal(gemini.n, 0);
      assert.equal((await ai(url, { 'X-Access-Code': 'kazgasa-2026' })).status, 200);
      assert.equal(((await (await fetch(`${url}/api/health`)).json()) as { needsAccessCode: boolean }).needsAccessCode, true);
    });
  });

  it('«Проверить код»: верный — 200, неверный — 401; 20 неверных в час с IP — 429', async () => {
    await withServer({ ...base, accessCode: 'kazgasa-2026' }, async (url) => {
      const check = (code: string) => fetch(`${url}/api/access-check`, { method: 'POST', headers: { 'X-Access-Code': code } });
      assert.equal((await check('kazgasa-2026')).status, 200);
      for (let i = 0; i < 20; i++) assert.equal((await check(`x${i}`)).status, 401);
      assert.equal((await check('x21')).status, 429);
    });
  });

  it('лимит: 30 запросов к ИИ в час с устройства, 31-й — 429 «снова через …»; другое устройство — можно', async () => {
    await withServer({ ...base, accessCode: 'c0de', aiPerHourDevice: 30 }, async (url, _g, clock) => {
      const dev = (id: string) => ({ 'X-Access-Code': 'c0de', 'X-Device-Id': id });
      for (let i = 0; i < 30; i++) assert.equal((await ai(url, dev('device-aaaa-1111'))).status, 200);
      const over = await ai(url, dev('device-aaaa-1111'));
      assert.equal(over.status, 429);
      const body = (await over.json()) as { error: { code: string; message: string } };
      assert.equal(body.error.code, 'HOURLY_LIMIT');
      assert.match(body.error.message, /30 запросов к ИИ в час/);
      assert.equal((await ai(url, dev('device-bbbb-2222'))).status, 200);
      clock.t = 60 * 60 * 1000 + 1;
      assert.equal((await ai(url, dev('device-aaaa-1111'))).status, 200);
    });
  });
});
