// Режим «Любой вопрос» и признак «нет ответа» у «По нормам». Настоящих запросов к Google нет.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import { buildGeneralSystemPrompt, CHECK_IN_NORM, finalizeGeneralAnswer, GENERAL_FOOTER, scrubNormRefs } from './general.ts';
import type { NormsIndex } from './norms-index.ts';
import { NOT_FOUND_ANSWER } from './rag.ts';
import { createRateLimiter } from './rate-limit.ts';
import { parseChatRequest } from './validate.ts';

const NOTE = `(${CHECK_IN_NORM})`;

describe('«Любой вопрос»: ссылки на нормы убираются кодом', () => {
  it('документ + пункт → одна пометка, предлог сохраняет смысл', () => {
    assert.equal(
      scrubNormRefs('По СП РК EN 1993-1-1, п. 6.2.3, сечение проверяют на изгиб.').text,
      `По норме ${NOTE}, сечение проверяют на изгиб.`,
    );
  });

  it('СНиП и ГОСТ с номерами; точка в конце предложения остаётся', () => {
    assert.equal(scrubNormRefs('Это есть в СНиП II-23-81* и ГОСТ 8239-89.').text, `Это есть в норме ${NOTE}.`);
  });

  it('таблица и ссылка в квадратных скобках', () => {
    const r = scrubNormRefs('Классы даны в Таблице 5.2 [СП РК EN 1993-1-1:2005/2011, п. 5.5.2].');
    assert.equal(r.text, `Классы даны в норме ${NOTE}.`);
    assert.equal(r.removed, 3);
  });

  it('формула нормы и «см. EN …» в скобках', () => {
    assert.equal(scrubNormRefs('Считают по формуле (6.13) (см. EN 1993-1-1).').text, `Считают по норме ${NOTE}.`);
  });

  it('пункт словом, Еврокод в начале предложения', () => {
    assert.equal(
      scrubNormRefs('Еврокод 3 даёт γM0 = 1,0. Подробнее — пункт 6.1.').text,
      `Норма ${NOTE} даёт γM0 = 1,0. Подробнее — ${NOTE}.`,
    );
  });

  it('обычный учебный ответ не меняется: числа, единицы, десятичные дроби', () => {
    for (const t of [
      '1 кН·м ≈ 101,97 кгс·м, так как 1 кгс = 9,80665 Н.',
      'Wpl больше Wel примерно в 1,1–1,2 раза. Шаг 2.5 мм, I = b·h³/12.',
      'Момент инерции сечения прямоугольника — b·h³/12, единицы см⁴.',
    ]) {
      assert.deepEqual(scrubNormRefs(t), { text: t, removed: 0 });
    }
  });

  it('последняя строка — GENERAL_FOOTER, ровно одна (даже если модель её уже написала)', () => {
    assert.equal(finalizeGeneralAnswer('Ответ.').answer, `Ответ.\n\n${GENERAL_FOOTER}`);
    assert.equal(finalizeGeneralAnswer(`Ответ.\n\n${GENERAL_FOOTER}.`).answer, `Ответ.\n\n${GENERAL_FOOTER}`);
  });

  it('промпт: любая учебная тема, без номеров пунктов и документов норм', () => {
    const p = buildGeneralSystemPrompt('student', 'РПЗС');
    assert.match(p, /любая учебная/);
    assert.match(p, /НЕ называй номера пунктов/);
    assert.match(p, /проверьте в тексте нормы/);
    assert.match(p, /РПЗС/);
  });
});

describe('проверка запроса: режим', () => {
  const base = { question: 'Что такое момент инерции?', role: 'student', group: 'РПЗС' };
  it('без mode — «По нормам» (старые версии приложения)', () => {
    const r = parseChatRequest(base);
    assert.equal(r.ok && r.value.mode, 'norms');
  });
  it('general принимается; неизвестный режим — ошибка', () => {
    const r = parseChatRequest({ ...base, mode: 'general' });
    assert.equal(r.ok && r.value.mode, 'general');
    const bad = parseChatRequest({ ...base, mode: 'free' });
    assert.equal(bad.ok, false);
  });
  it('прикреплённый расчёт в «Любом вопросе» не используется', () => {
    const r = parseChatRequest({ ...base, mode: 'general', calcContext: 'Изгиб 91 %' });
    assert.equal(r.ok && r.value.calcContext, undefined);
  });
});

/** Индекс из одного фрагмента — для «По нормам». */
const INDEX: NormsIndex = {
  model: 'test-embed',
  dims: 3,
  built: '2026-12-15',
  documents: [{ docId: 'doc-a', number: 'СН РК 1.01-01-2011', title: 'Тест', fragments: 1 }],
  fragments: [{ docId: 'doc-a', number: 'СН РК 1.01-01-2011', part: 'main', edition: null, clause: '1.1', page: null, text: '1.1 Тестовый пункт.' }],
  vectors: new Float32Array([1, 0, 0]),
};

interface Env {
  url: string;
  gemini: GeminiRequest[];
  embeds: { n: number };
}

async function withServer(
  opts: { answer: GeminiResult; withIndex?: boolean; config?: Partial<Config>; perMinute?: number },
  run: (env: Env) => Promise<void>,
) {
  const gemini: GeminiRequest[] = [];
  const embeds = { n: 0 };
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
      ...(opts.withIndex === false
        ? {}
        : {
            normsIndex: INDEX,
            embedQuery: async () => {
              embeds.n++;
              return { ok: true as const, vector: [1, 0, 0] };
            },
          }),
      overloadPauseMs: 0,
      log: () => {},
    }),
  );
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  try {
    await run({ url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, gemini, embeds });
  } finally {
    await new Promise<void>((r) => s.close(() => r()));
  }
}

const ask = (url: string, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  fetch(`${url}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ role: 'student', group: 'РПЗС', ...body }),
  });

type ChatBody = { answer: string; sources: unknown[]; mode: string; notFound: boolean; cached: boolean };

describe('HTTP: режим «Любой вопрос»', () => {
  it('отвечает без поиска по нормам и без индекса; ссылки убраны; последняя строка — GENERAL_FOOTER', async () => {
    const text = 'Момент инерции характеризует жёсткость сечения. По СП РК EN 1993-1-1, п. 6.2.5, его берут из сортамента.';
    await withServer({ answer: { ok: true, text }, withIndex: false }, async ({ url, gemini, embeds }) => {
      const res = await ask(url, { question: 'Что такое момент инерции?', mode: 'general' });
      assert.equal(res.status, 200);
      const body = (await res.json()) as ChatBody;
      assert.equal(body.mode, 'general');
      assert.equal(body.notFound, false);
      assert.deepEqual(body.sources, []);
      assert.ok(!/п\. 6\.2\.5|1993/.test(body.answer));
      assert.ok(body.answer.includes(`По норме ${NOTE}`));
      assert.ok(body.answer.endsWith(GENERAL_FOOTER));
      assert.equal(embeds.n, 0);
      assert.equal(gemini.length, 1);
      assert.match(gemini[0].systemPrompt, /любая учебная/);
    });
  });

  it('кэш отдельный от «По нормам»: тот же вопрос в другом режиме снова идёт к Gemini', async () => {
    await withServer({ answer: { ok: true, text: 'Ответ.' } }, async ({ url, gemini }) => {
      const q = { question: 'Что такое момент инерции?' };
      assert.equal((await ask(url, { ...q, mode: 'general' })).status, 200);
      const again = (await (await ask(url, { ...q, mode: 'general' })).json()) as ChatBody;
      assert.equal(again.cached, true);
      assert.equal(gemini.length, 1);
      const norms = (await (await ask(url, q)).json()) as ChatBody;
      assert.equal(norms.cached, false);
      assert.equal(norms.mode, 'norms');
      assert.equal(gemini.length, 2);
    });
  });

  it('код доступа: без кода — 401 в обоих режимах, Gemini не вызывается', async () => {
    await withServer({ answer: { ok: true, text: 'Ответ.' }, config: { accessCode: 'c0de' } }, async ({ url, gemini }) => {
      assert.equal((await ask(url, { question: 'Вопрос', mode: 'general' })).status, 401);
      assert.equal((await ask(url, { question: 'Вопрос', mode: 'norms' })).status, 401);
      assert.equal(gemini.length, 0);
      assert.equal((await ask(url, { question: 'Вопрос', mode: 'general' }, { 'X-Access-Code': 'c0de' })).status, 200);
    });
  });

  it('лимит запросов общий: 2 в минуту — третий вопрос (в любом режиме) → 429', async () => {
    await withServer({ answer: { ok: true, text: 'Ответ.' }, perMinute: 2 }, async ({ url }) => {
      assert.equal((await ask(url, { question: 'Первый', mode: 'general' })).status, 200);
      assert.equal((await ask(url, { question: 'Второй' })).status, 200);
      const third = await ask(url, { question: 'Третий', mode: 'general' });
      assert.equal(third.status, 429);
      assert.equal(((await third.json()) as { error: { code: string } }).error.code, 'RATE_MINUTE');
    });
  });

  it('неизвестный режим → 400', async () => {
    await withServer({ answer: { ok: true, text: 'Ответ.' } }, async ({ url }) => {
      assert.equal((await ask(url, { question: 'Вопрос', mode: 'free' })).status, 400);
    });
  });
});

describe('HTTP: «По нормам» — признак «ответа нет»', () => {
  it('отказ модели → notFound: true (приложение покажет кнопку «Любой вопрос»)', async () => {
    await withServer({ answer: { ok: true, text: `${NOT_FOUND_ANSWER} Поищите в разделе «Нормы».` } }, async ({ url }) => {
      const body = (await (await ask(url, { question: 'Как перевести кН в кгс?' })).json()) as ChatBody;
      assert.equal(body.mode, 'norms');
      assert.equal(body.notFound, true);
    });
  });

  it('ответ по фрагменту → notFound: false', async () => {
    await withServer({ answer: { ok: true, text: 'Так сказано [СН РК 1.01-01-2011, п. 1.1].' } }, async ({ url }) => {
      const body = (await (await ask(url, { question: 'Что в пункте?' })).json()) as ChatBody;
      assert.equal(body.notFound, false);
    });
  });
});
