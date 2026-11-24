// «Объяснить с ИИ» (/api/explain). Gemini подменён — в интернет не ходим.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import {
  buildExplainContents,
  buildExplainSystemPrompt,
  clauseRefs,
  fragmentMatches,
  fragmentsForRefs,
  parseExplainRequest,
  unknownNumbers,
  type ExplainRequest,
} from './explain.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import type { NormFragment, NormsIndex } from './norms-index.ts';
import { createRateLimiter } from './rate-limit.ts';

const SP = 'СП РК EN 1993-1-1:2005/2011';
const frag = (clause: string, text: string, part: NormFragment['part'] = 'main'): NormFragment => ({
  docId: 'sp-rk-en-1993-1-1-2005-2011',
  number: SP,
  part,
  edition: null,
  clause,
  page: null,
  text,
});

const INDEX: NormsIndex = {
  model: 'test',
  dims: 1,
  built: '2026-11-25',
  documents: [{ docId: 'sp-rk-en-1993-1-1-2005-2011', number: SP, title: 'Стальные конструкции', fragments: 5 }],
  fragments: [
    frag('5.5.2', '5.5.2 Классификация (1) Различают четыре класса поперечных сечений'),
    frag('6.2.5', '6.2.5 Изгибаемые элементы (1)Р … (6.12)'),
    frag('6.2.6', '6.2.6 Элементы, подверженные действию поперечной силы (6.17)'),
    frag('6.2.8–6.2.9', '6.2.8 Элементы, подверженные действию изгибающего момента и поперечной силы'),
    frag('6.2.5', 'НП: другое', 'na'),
  ],
  vectors: new Float32Array([1, 1, 1, 1, 1]),
};

/** Как отправляет приложение (steel/explain.ts): проверка балки 406×178×74 UB. */
const REQUEST: ExplainRequest = {
  role: 'student',
  group: 'РПЗС',
  title: 'Стальная балка 406×178×74 UB, S275',
  verdict: 'ok',
  inputs: [
    { label: 'Пролёт L', value: '6 м' },
    { label: 'Расчётная нагрузка qEd', value: '60 кН/м' },
  ],
  checks: [
    { title: 'Изгиб', status: 'ok', percent: 65, detail: 'MEd = 270,0 кН·м; Mc,Rd = 412,8 кН·м' },
    { title: 'Срез', status: 'ok', percent: 27, detail: 'VEd = 180,0 кН; Vpl,Rd = 664,4 кН' },
    { title: 'Прогиб', status: 'ok', percent: 62, detail: 'w = 14,95 мм; допустимый 24,00 мм' },
  ],
  steps: [
    { title: 'Класс сечения', text: 'Сечение — класс 1.', ref: `${SP}, п. 5.5.2(6), (8), стр. 40; ${SP}, п. 5.5.2(8), Таблица 5.2, стр. 42` },
    { title: 'Срез', text: 'Vpl,Rd = 664,4 кН', ref: `${SP}, п. 6.2.6(1)–(3), формулы (6.17), (6.18), стр. 51–52` },
    { title: 'Изгиб', text: 'Mc,Rd = 412,8 кН·м', ref: `${SP}, п. 6.2.5, формулы (6.12)–(6.14), стр. 51` },
    { title: 'Изгиб с учётом среза', text: 'пренебрегаем', ref: `${SP}, п. 6.2.8(2), (3), (5), стр. 55` },
    { title: 'Прогиб', text: 'w = 14,95 мм', ref: 'НТП РК 03-01-1.1-2011, п. 9.2, пример 28, стр. 185' },
  ],
  notes: ['Балка раскреплена от бокового выпучивания.'],
};

describe('объяснение: запрос и фрагменты норм по пунктам', () => {
  it('запрос приложения принимается; без проверок, с лишним или длинным — нет', () => {
    assert.equal(parseExplainRequest(REQUEST).ok, true);
    assert.equal(parseExplainRequest({ ...REQUEST, checks: 'x' }).ok, false);
    assert.equal(parseExplainRequest({ ...REQUEST, verdict: 'maybe' }).ok, false);
    assert.equal(parseExplainRequest({ ...REQUEST, title: 'a'.repeat(500) }).ok, false);
    assert.equal(parseExplainRequest({ ...REQUEST, notes: [1] }).ok, false);
  });

  it('пункты из ссылок хода расчёта: документ без года + номер пункта, без повторов', () => {
    assert.deepEqual(clauseRefs(REQUEST.steps), [
      { doc: 'СП РК EN 1993-1-1', clause: '5.5.2' },
      { doc: 'СП РК EN 1993-1-1', clause: '6.2.6' },
      { doc: 'СП РК EN 1993-1-1', clause: '6.2.5' },
      { doc: 'СП РК EN 1993-1-1', clause: '6.2.8' },
      { doc: 'НТП РК 03-01-1.1-2011', clause: '9.2' },
    ]);
  });

  it('фрагмент подходит: тот же пункт, подпункт, диапазон «6.2.8–6.2.9»; НП и чужой пункт — нет', () => {
    const ref = { doc: 'СП РК EN 1993-1-1', clause: '6.2.8' };
    assert.equal(fragmentMatches(frag('6.2.8–6.2.9', ''), ref), true);
    assert.equal(fragmentMatches(frag('6.2.8.1', ''), ref), true);
    assert.equal(fragmentMatches(frag('6.2.80', ''), ref), false);
    assert.equal(fragmentMatches(frag('6.2.8', '', 'na'), ref), false);
    assert.deepEqual(
      fragmentsForRefs(INDEX, clauseRefs(REQUEST.steps)).map((f) => f.clause),
      ['5.5.2', '6.2.6', '6.2.5', '6.2.8–6.2.9'],
    );
  });

  it('инструкция: числа не пересчитывать, пункты только из фрагментов; в запросе — фрагменты и результат', () => {
    assert.match(buildExplainSystemPrompt('student'), /Не пересчитывай/);
    assert.match(buildExplainSystemPrompt('student'), /только на пункты из «Найденных фрагментов норм»/);
    const text = JSON.stringify(buildExplainContents(REQUEST, INDEX.fragments.slice(0, 2)));
    assert.match(text, /Фрагмент 1 — СП РК EN 1993-1-1:2005\/2011, п\. 5\.5\.2/);
    assert.match(text, /Изгиб: проходит, использование 65 %/);
  });
});

describe('объяснение: ИИ не пересчитывает числа', () => {
  it('числа из результата — можно; номера пунктов, формул и документов — не считаются', () => {
    const ok =
      'Балка проходит: самая напряжённая проверка — изгиб, 65 % (MEd = 270,0 кН·м при Mc,Rd = 412,8 кН·м) ' +
      '[СП РК EN 1993-1-1:2005/2011, п. 6.2.5]. По формуле (6.17) срез — 27 %. Сечение класса 1, запас по прогибу — 24,00 мм.';
    assert.deepEqual(unknownNumbers(ok, REQUEST), []);
  });

  it('новое число с дробью, процентом или единицей — ловится', () => {
    assert.deepEqual(unknownNumbers('Запас по изгибу 35 %, момент 280,5 кН·м, прогиб 15 мм.', REQUEST), ['35 %', '280,5 кН·м', '15 мм']);
  });

  it('общие константы можно: «меньше 100 %», «≤ 1,0»; запас «16 %» (100 − 84) — пересчёт, ловится', () => {
    assert.deepEqual(unknownNumbers('Использование меньше 100 %, условие ≤ 1,0 выполнено.', REQUEST), []);
    assert.deepEqual(unknownNumbers('Запас по срезу 16 %.', REQUEST), ['16 %']);
  });

  it('целые без единиц («класс 1», «в 2 раза») не проверяются; «м» в начале слова — не единица', () => {
    assert.deepEqual(unknownNumbers('Класс 1, в 2 раза меньше; 3 места.', REQUEST), []);
  });
});

describe('HTTP /api/explain (Gemini подменён)', () => {
  const config: Config = { apiKey: 'KEY', model: 'main', fallbackModel: '', port: 0, perMinute: 20, perDay: 100 };

  async function withServer(
    opts: { answer: GeminiResult; index?: NormsIndex | null },
    run: (url: string, calls: GeminiRequest[], logs: string[]) => Promise<void>,
  ) {
    const calls: GeminiRequest[] = [];
    const logs: string[] = [];
    const s = createServer(
      createHandler({
        overloadPauseMs: 0,
        config,
        limiter: createRateLimiter(20, 100),
        cache: createCache(),
        callGemini: async (req) => {
          calls.push(req);
          return opts.answer;
        },
        log: (l) => logs.push(l),
        normsIndex: opts.index === undefined ? INDEX : opts.index,
        embedQuery: async () => ({ ok: true, vector: [1] }),
      }),
    );
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    try {
      await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/explain`, calls, logs);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  }
  const post = (url: string, b: unknown) => fetch(url, { method: 'POST', body: JSON.stringify(b) });

  it('успех: объяснение, пометка «пересказ ИИ», источники — пункты из ответа; повтор — из кэша', async () => {
    const answer: GeminiResult = {
      ok: true,
      text: 'Балка проходит, самая напряжённая проверка — изгиб, 65 % [СП РК EN 1993-1-1:2005/2011, п. 6.2.5].',
    };
    await withServer({ answer }, async (url, calls, logs) => {
      const res = await post(url, REQUEST);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { answer: string; disclaimer: string; sources: { label: string }[] };
      assert.match(body.answer, /изгиб, 65 %/);
      assert.equal(body.disclaimer, 'Пересказ ИИ, расчёт выполнен по формулам.');
      assert.deepEqual(body.sources.map((s) => s.label), ['СП РК EN 1993-1-1:2005/2011, п. 6.2.5']);
      assert.match(JSON.stringify(calls[0].contents), /6\.2\.5 Изгибаемые элементы/);
      assert.ok(!logs.join('').includes('406×178×74'));
      const again = (await (await post(url, REQUEST)).json()) as { cached: boolean };
      assert.equal(again.cached, true);
      assert.equal(calls.length, 1);
    });
  });

  it('ИИ назвал новое число → 422 UNVERIFIED_NUMBERS', async () => {
    await withServer({ answer: { ok: true, text: 'Запас 35 % [СП РК EN 1993-1-1:2005/2011, п. 6.2.5].' } }, async (url) => {
      const res = await post(url, REQUEST);
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'UNVERIFIED_NUMBERS');
    });
  });

  it('ИИ сослался на пункт не из фрагментов → 422 UNVERIFIED', async () => {
    await withServer({ answer: { ok: true, text: 'Смотрите п. 6.3.2.' } }, async (url) => {
      const res = await post(url, REQUEST);
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'UNVERIFIED');
    });
  });

  it('нет индекса → 503, Gemini не вызывается; плохой запрос → 400', async () => {
    await withServer({ answer: { ok: true, text: 'x' }, index: null }, async (url, calls) => {
      assert.equal((await post(url, REQUEST)).status, 503);
      assert.equal((await post(url, { title: 'x' })).status, 400);
      assert.equal(calls.length, 0);
    });
  });
});
