// Тесты ИИ по документам норм: поиск, правила ответа, маршруты. Gemini и эмбеддинги подменены — в интернет не ходим.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import {
  buildAskPrompt,
  citedFragments,
  createMemorySummaryStore,
  fragmentLabel,
  NOT_FOUND_ANSWER,
  parseAskRequest,
  unknownClauses,
} from './norms-ai.ts';
import { searchDocument, summaryMaterial, type NormFragment, type NormsIndex } from './norms-index.ts';
import { createRateLimiter } from './rate-limit.ts';

const frag = (clause: string, text: string, docId = 'doc-a', extra: Partial<NormFragment> = {}): NormFragment => ({
  docId,
  number: docId === 'doc-a' ? 'СП РК EN 1993-1-1:2005/2011' : 'СН РК 5.01-02-2013',
  part: 'main',
  edition: null,
  clause,
  page: null,
  text,
  ...extra,
});

// Векторы по 3 числа: [растяжение, сжатие, основания]
const INDEX: NormsIndex = {
  model: 'test-embed',
  dims: 3,
  built: '2026-11-23',
  documents: [
    { docId: 'doc-a', number: 'СП РК EN 1993-1-1:2005/2011', title: 'Проектирование стальных конструкций', fragments: 4 },
    { docId: 'doc-b', number: 'СН РК 5.01-02-2013', title: 'Основания зданий', fragments: 1 },
  ],
  fragments: [
    frag('1.1', '1.1 Область применения\nНастоящий стандарт применяется при проектировании стальных конструкций.'),
    frag('6.2.3', '6.2.3 Центрально-растянутые элементы\n(1) Расчетное значение растягивающей силы должно удовлетворять условию (6.5). См. также 6.2.9.3(2).'),
    frag('6.2.4', '6.2.4 Центрально-сжатые элементы\n(1) Расчетное значение сжимающей силы ...'),
    frag('3.1–3.5', '3.1 Термины ... 3.5 Фундамент'),
    frag('5.2.2', '5.2.2 Расчет оснований по деформациям ...', 'doc-b'),
  ],
  vectors: new Float32Array([0.1, 0.1, 0, 1, 0, 0, 0, 1, 0, 0.3, 0.3, 0.3, 0, 0, 1]),
};

describe('поиск и материал для пересказа', () => {
  it('ищем только в своём документе, ближайший — первый', () => {
    const hits = searchDocument(INDEX, 'doc-a', [1, 0, 0], 2);
    assert.deepEqual(hits.map((h) => h.fragment.clause), ['6.2.3', '3.1–3.5']);
    assert.ok(searchDocument(INDEX, 'doc-a', [0, 0, 1], 10).every((h) => h.fragment.docId === 'doc-a'));
  });

  it('пересказ: начало документа (раздел 1) и заголовки разделов (только 1–2 уровня: «6», «6.2», не «6.2.3»)', () => {
    const m = summaryMaterial(INDEX, 'doc-a');
    assert.deepEqual(m.intro.map((f) => f.clause), ['1.1']);
    assert.deepEqual(m.headings, ['1.1 Область применения', '3.1 Термины ... 3.5 Фундамент']);
  });
});

describe('правила ответа', () => {
  const frags = INDEX.fragments.slice(0, 4);

  it('пункты из фрагментов и из их текста — можно; придуманный пункт — нельзя', () => {
    assert.deepEqual(unknownClauses('Растяжение — по [п. 6.2.3], см. также п. 6.2.9.3.', frags), []);
    assert.deepEqual(unknownClauses('Термины — п. 3.4.', frags), []); // внутри диапазона 3.1–3.5
    assert.deepEqual(unknownClauses('Устойчивость проверяют по п. 6.3.1.', frags), ['6.3.1']);
  });

  it('источники — те фрагменты, на которые сослался ответ', () => {
    assert.deepEqual(citedFragments('Ответ [п. 6.2.4]', frags).map((f) => f.clause), ['6.2.4']);
  });

  it('подпись фрагмента', () => {
    assert.equal(fragmentLabel({ clause: '6.2.3', edition: null }), 'п. 6.2.3');
    assert.equal(fragmentLabel({ clause: 'НП 2.1', edition: 'изм. 2021' }), 'НП п. 2.1 (изм. 2021)');
    assert.equal(fragmentLabel({ clause: 'вводная часть', edition: null }), 'вводная часть');
  });

  it('инструкция: только фрагменты, ссылка на пункт, «нет ответа», формулы не переписывать', () => {
    const p = buildAskPrompt('СП РК EN 1993-1-1:2005/2011', 'Сталь', 'как проверить растяжение?', frags, []);
    assert.match(p.system, /ТОЛЬКО переданные фрагменты/);
    assert.match(p.system, /\[п\. 6\.2\.3\]/);
    assert.ok(p.system.includes(NOT_FOUND_ANSWER));
    assert.match(p.system, /Не переписывай формулы/);
    assert.match(JSON.stringify(p.contents), /Фрагмент 2 — п\. 6\.2\.3/);
  });

  it('запрос: документ и вопрос обязательны, история обрезается', () => {
    assert.equal(parseAskRequest({ docId: 'doc-a', question: ' ' }).ok, false);
    assert.equal(parseAskRequest({ docId: '../x', question: 'вопрос' }).ok, false);
    const r = parseAskRequest({ docId: 'doc-a', question: 'вопрос', history: Array(20).fill({ role: 'user', text: 'x' }) });
    assert.equal(r.ok && r.value.history.length, 6);
  });
});

describe('HTTP /api/norms/* (Gemini подменён)', () => {
  const config: Config = { apiKey: 'KEY', model: 'main', fallbackModel: '', port: 0, perMinute: 10, perDay: 100 };

  async function withServer(
    opts: { answer: GeminiResult; index?: NormsIndex | null; embedStatus?: number },
    run: (base: string, calls: GeminiRequest[], logs: string[]) => Promise<void>,
  ) {
    const calls: GeminiRequest[] = [];
    const logs: string[] = [];
    const s = createServer(
      createHandler({
        config,
        limiter: createRateLimiter(10, 100),
        cache: createCache(),
        callGemini: async (req) => {
          calls.push(req);
          return opts.answer;
        },
        log: (l) => logs.push(l),
        normsIndex: opts.index === undefined ? INDEX : opts.index,
        embedQuery: async () => (opts.embedStatus ? { ok: false, status: opts.embedStatus } : { ok: true, vector: [1, 0, 0] }),
        summaries: createMemorySummaryStore(),
      }),
    );
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    try {
      await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/norms`, calls, logs);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  }
  const post = (url: string, b: unknown) => fetch(url, { method: 'POST', body: JSON.stringify(b) });

  it('список проиндексированных документов', async () => {
    await withServer({ answer: { ok: true, text: '' } }, async (base) => {
      const body = (await (await fetch(`${base}/indexed`)).json()) as { ready: boolean; documents: { docId: string }[] };
      assert.equal(body.ready, true);
      assert.deepEqual(body.documents.map((d) => d.docId), ['doc-a', 'doc-b']);
    });
  });

  it('вопрос: ответ со ссылкой на пункт и источниками; в логе нет текста вопроса', async () => {
    await withServer({ answer: { ok: true, text: 'Проверяют по условию (6.5) [п. 6.2.3].' } }, async (base, calls, logs) => {
      const res = await post(`${base}/ask`, { docId: 'doc-a', question: 'Как проверить растянутый элемент?' });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { answer: string; note: string; sources: { label: string }[] };
      assert.deepEqual(body.sources.map((s) => s.label), ['п. 6.2.3']);
      assert.match(body.note, /сверяйтесь с оригиналом/);
      assert.match(JSON.stringify(calls[0].contents), /6\.2\.3 Центрально-растянутые/);
      assert.ok(!logs.join('').includes('растянутый'));
    });
  });

  it('ИИ сослался на пункт не из фрагментов — ответ скрыт (422)', async () => {
    await withServer({ answer: { ok: true, text: 'Смотрите п. 9.9.9.' } }, async (base) => {
      const res = await post(`${base}/ask`, { docId: 'doc-a', question: 'Что-то?' });
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'UNVERIFIED');
    });
  });

  it('пересказ: второй раз — из кэша, Gemini не вызывается', async () => {
    await withServer({ answer: { ok: true, text: 'О чём: про сталь.' } }, async (base, calls) => {
      const first = (await (await post(`${base}/summary`, { docId: 'doc-a' })).json()) as { summary: string; cached: boolean };
      const second = (await (await post(`${base}/summary`, { docId: 'doc-a' })).json()) as { cached: boolean };
      assert.equal(first.summary, 'О чём: про сталь.');
      assert.equal(first.cached, false);
      assert.equal(second.cached, true);
      assert.equal(calls.length, 1);
    });
  });

  it('дневной лимит эмбеддингов — понятное сообщение «после 13:00», Gemini не вызывается', async () => {
    await withServer({ answer: { ok: true, text: 'x' }, embedStatus: 429 }, async (base, calls) => {
      const res = await post(`${base}/ask`, { docId: 'doc-a', question: 'Что-то?' });
      assert.equal(res.status, 429);
      const body = (await res.json()) as { error: { code: string; message: string } };
      assert.equal(body.error.code, 'EMBED_LIMIT');
      assert.match(body.error.message, /13:00/);
      assert.equal(calls.length, 0);
    });
  });

  it('документ не в индексе — 404; индекса нет — 503 с подсказкой', async () => {
    await withServer({ answer: { ok: true, text: '' } }, async (base) => {
      assert.equal((await post(`${base}/summary`, { docId: 'doc-zzz' })).status, 404);
    });
    await withServer({ answer: { ok: true, text: '' }, index: null }, async (base) => {
      const res = await post(`${base}/summary`, { docId: 'doc-a' });
      assert.equal(res.status, 503);
      assert.match(((await res.json()) as { error: { message: string } }).error.message, /index:norms/);
    });
  });
});
