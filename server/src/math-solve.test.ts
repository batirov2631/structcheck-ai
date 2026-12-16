// «Решение по фото»: разбор строгого JSON от модели и HTTP с поддельным Gemini. Настоящих запросов к Google нет.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import { buildMathSolvePrompt, parseMathSolveRequest, parseMathSolveResponse } from './math-solve.ts';
import { createRateLimiter } from './rate-limit.ts';

describe('решение по фото: ответ модели', () => {
  it('число, корни, текст', () => {
    assert.deepEqual(parseMathSolveResponse('{"steps":["3,5+1 = 4,5","4,5² = 20,25"],"answerKind":"number","answerNumber":36.5}'), {
      steps: ['3,5+1 = 4,5', '4,5² = 20,25'],
      answer: { kind: 'number', value: 36.5 },
    });
    assert.deepEqual(parseMathSolveResponse('{"steps":["240 ÷ 3 = 80"],"answerKind":"number","answerNumber":80,"answerUnit":"км/ч"}')?.answer, {
      kind: 'number',
      value: 80,
      unit: 'км/ч',
    });
    assert.deepEqual(parseMathSolveResponse('{"steps":["D = 1"],"answerKind":"roots","answerVariable":"x","answerRoots":[2,3]}')?.answer, {
      kind: 'roots',
      variable: 'x',
      values: [2, 3],
    });
    assert.deepEqual(parseMathSolveResponse('{"steps":["D < 0"],"answerKind":"roots","answerVariable":"x","answerRoots":[]}')?.answer, {
      kind: 'roots',
      variable: 'x',
      values: [],
    });
    assert.deepEqual(parseMathSolveResponse('```json\n{"steps":["∫x dx"],"answerKind":"text","answerText":"x²/2 + C"}\n```')?.answer, {
      kind: 'text',
      text: 'x²/2 + C',
    });
  });

  it('итог не по форме — text, проверять кодом нечего', () => {
    assert.deepEqual(parseMathSolveResponse('{"steps":["…"],"answerKind":"number","answerNumber":"сорок","answerText":"40"}')?.answer, {
      kind: 'text',
      text: '40',
    });
    // Корни не числа — не корни; странная переменная — x.
    assert.equal(parseMathSolveResponse('{"steps":["…"],"answerKind":"roots","answerRoots":["a"],"answerText":"x = a"}')?.answer.kind, 'text');
    assert.deepEqual(parseMathSolveResponse('{"steps":["…"],"answerKind":"roots","answerVariable":"икс","answerRoots":[1]}')?.answer, {
      kind: 'roots',
      variable: 'x',
      values: [1],
    });
    // Нет итога — последний шаг.
    assert.deepEqual(parseMathSolveResponse('{"steps":["a","x = 5"],"answerKind":"number"}')?.answer, { kind: 'text', text: 'x = 5' });
  });

  it('шаги чистятся: без «Ответ:», без **, не больше 20; не JSON — null', () => {
    const r = parseMathSolveResponse(JSON.stringify({ steps: ['**Шаг**  1', 'Ответ: 5', ...Array(30).fill('ш')], answerKind: 'number', answerNumber: 5 }));
    assert.equal(r?.steps[0], 'Шаг 1');
    assert.ok(!r?.steps.includes('Ответ: 5'));
    assert.equal(r?.steps.length, 20);
    assert.equal(parseMathSolveResponse('Ответ: 42'), null);
    assert.equal(parseMathSolveResponse('{"answerKind":"number"}'), null);
  });

  it('запрос: пример текстом до 200 знаков; тип по умолчанию — «other»', () => {
    assert.equal(parseMathSolveRequest({}).ok, false);
    assert.equal(parseMathSolveRequest({ problem: 'x'.repeat(201) }).ok, false);
    const r = parseMathSolveRequest({ problem: ' 2x+3=11 ', type: 'equation' });
    assert.deepEqual(r, { ok: true, value: { problem: '2x+3=11', type: 'equation' } });
    assert.deepEqual(parseMathSolveRequest({ problem: 'задача', type: 'что-то' }), { ok: true, value: { problem: 'задача', type: 'other' } });
    assert.match(buildMathSolvePrompt({ problem: '2x+3=11', type: 'equation' }), /answerRoots/);
  });
});

async function withServer(
  opts: { answer: GeminiResult; config?: Partial<Config>; perMinute?: number },
  run: (url: string, gemini: GeminiRequest[], logs: string[]) => Promise<void>,
) {
  const gemini: GeminiRequest[] = [];
  const logs: string[] = [];
  const config: Config = { apiKey: 'KEY', model: 'm', fallbackModel: '', port: 0, perMinute: 100, perDay: 1000, ...opts.config };
  const s = createServer(
    createHandler({
      config,
      limiter: createRateLimiter(opts.perMinute ?? 100, 1000),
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
  fetch(`${url}/api/math-solve`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const answer = (o: unknown): GeminiResult => ({ ok: true, text: JSON.stringify(o) });
const ROOTS = answer({ steps: ['2x = 8', 'x = 4'], answerKind: 'roots', answerVariable: 'x', answerRoots: [4] });

describe('HTTP: /api/math-solve (Gemini подменён)', () => {
  it('пример → шаги и итог; Gemini просят строго JSON', async () => {
    await withServer({ answer: ROOTS }, async (url, gemini) => {
      const res = await post(url, { problem: '2x+3=11', type: 'equation' });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { steps: string[]; answer: unknown };
      assert.deepEqual(body.steps, ['2x = 8', 'x = 4']);
      assert.deepEqual(body.answer, { kind: 'roots', variable: 'x', values: [4] });
      assert.equal(gemini[0].generationConfig?.responseMimeType, 'application/json');
    });
  });

  it('не JSON → 502 BAD_ANSWER; плохой запрос → 400; код доступа → 401', async () => {
    await withServer({ answer: { ok: true, text: 'Ответ: 4' } }, async (url) => {
      const res = await post(url, { problem: '2x+3=11' });
      assert.equal(res.status, 502);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'BAD_ANSWER');
      assert.equal((await post(url, { problem: '' })).status, 400);
    });
    await withServer({ answer: ROOTS, config: { accessCode: 'c0de' } }, async (url, gemini) => {
      assert.equal((await post(url, { problem: '1+1' })).status, 401);
      assert.equal(gemini.length, 0);
      assert.equal((await post(url, { problem: '1+1' }, { 'X-Access-Code': 'c0de' })).status, 200);
    });
  });

  it('лимит запросов: 1 в минуту — второй → 429; пример и ключ не попадают в лог', async () => {
    await withServer({ answer: ROOTS, perMinute: 1 }, async (url, _g, logs) => {
      assert.equal((await post(url, { problem: '777x+31=0' })).status, 200);
      assert.equal((await post(url, { problem: '777x+31=0' })).status, 429);
      const all = logs.join('\n');
      assert.ok(!all.includes('777'));
      assert.ok(!all.includes('KEY'));
    });
  });
});
