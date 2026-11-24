// Поиск по нормам в ИИ-чате (RAG): поиск, правила ответа, маршрут /api/chat. Gemini подменён — в интернет не ходим.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import { searchNorms, type NormFragment, type NormsIndex } from './norms-index.ts';
import {
  bracketCitations,
  buildRagContents,
  citedFragments,
  clauseLabel,
  isNotFound,
  mergeByClause,
  NOT_FOUND_ANSWER,
  relevantHits,
  sourceLabel,
  unknownClauses,
} from './rag.ts';
import { createRateLimiter } from './rate-limit.ts';

const frag = (docId: string, number: string, clause: string, text: string): NormFragment => ({
  docId,
  number,
  part: 'main',
  edition: null,
  clause,
  page: 12,
  text,
});

// Векторы по 3 числа: [сталь, снег, основания]
const INDEX: NormsIndex = {
  model: 'test-embed',
  dims: 3,
  built: '2026-11-24',
  documents: [
    { docId: 'en1993', number: 'СП РК EN 1993-1-1:2005/2011', title: 'Проектирование стальных конструкций', fragments: 2 },
    { docId: 'en1991', number: 'СП РК EN 1991-1-3:2004/2011', title: 'Снеговые нагрузки', fragments: 1 },
    { docId: 'sn501', number: 'СН РК 5.01-02-2013', title: 'Основания зданий', fragments: 1 },
  ],
  fragments: [
    frag('en1993', 'СП РК EN 1993-1-1:2005/2011', '6.2.3', '6.2.3 Центрально-растянутые элементы\n(1) Расчетное значение растягивающей силы должно удовлетворять условию (6.5). См. 6.2.9.3(2).'),
    frag('en1993', 'СП РК EN 1993-1-1:2005/2011', '6.2.4', '6.2.4 Центрально-сжатые элементы'),
    frag('en1991', 'СП РК EN 1991-1-3:2004/2011', '5.2', '5.2 Схемы приложения нагрузок на покрытие'),
    frag('sn501', 'СН РК 5.01-02-2013', '5.2.2', '5.2.2 Расчет оснований по деформациям производится на основное сочетание нагрузок'),
  ],
  vectors: new Float32Array([1, 0, 0, 0.8, 0.2, 0, 0, 1, 0, 0, 0, 1]),
};

describe('поиск по нормам', () => {
  it('ближайшие фрагменты по всем документам, по убыванию близости', () => {
    const hits = searchNorms(INDEX, [0.9, 0.1, 0], 3);
    assert.deepEqual(hits.map((h) => h.fragment.clause), ['6.2.3', '6.2.4', '5.2']);
  });

  it('порог близости: далёкие фрагменты отбрасываются', () => {
    assert.deepEqual(searchNorms(INDEX, [0, 0, 1], 5, 0.5).map((h) => h.fragment.number), ['СН РК 5.01-02-2013']);
    assert.deepEqual(searchNorms(INDEX, [0.1, 0.1, 0.1], 5, 0.5), []);
  });
});

describe('правила ответа', () => {
  const frags = INDEX.fragments;

  it('подпись источника «документ, п. X»', () => {
    assert.equal(sourceLabel(frags[0]), 'СП РК EN 1993-1-1:2005/2011, п. 6.2.3');
    assert.equal(clauseLabel('НП 2.1'), 'НП, п. 2.1');
    assert.equal(clauseLabel('вводная часть'), 'вводная часть');
  });

  it('фрагменты уходят в Gemini с подписями рядом с вопросом', () => {
    const contents = buildRagContents([], 'Как проверить растянутый элемент?', frags.slice(0, 1));
    const text = JSON.stringify(contents);
    assert.match(text, /Фрагмент 1 — СП РК EN 1993-1-1:2005\/2011, п\. 6\.2\.3/);
    assert.match(text, /Вопрос: Как проверить растянутый элемент\?/);
  });

  it('пункт из фрагмента или из его текста — можно; придуманный — нельзя', () => {
    assert.deepEqual(unknownClauses('По [СП РК EN 1993-1-1:2005/2011, п. 6.2.3], см. п. 6.2.9.3.', frags), []);
    assert.deepEqual(unknownClauses('Устойчивость — п. 6.3.1.', frags), ['6.3.1']);
  });

  it('источники — фрагменты, на которые сослался ответ; «нет ответа» распознаётся', () => {
    assert.deepEqual(citedFragments('Ответ [СН РК 5.01-02-2013, п. 5.2.2]', frags).map((f) => f.clause), ['5.2.2']);
    assert.equal(isNotFound(`${NOT_FOUND_ANSWER} Посмотрите раздел «Нормы».`), true);
    assert.equal(isNotFound('Проверяют по п. 6.2.3.'), false);
  });
});

describe('отбор источников', () => {
  const shear1 = frag('en1993', 'СП РК EN 1993-1-1:2005/2011', '6.2.6', '6.2.6 Срез\n(1) Начало пункта');
  const shear2 = { ...frag('en1993', 'СП РК EN 1993-1-1:2005/2011', '6.2.6', '(4) Продолжение пункта'), page: 13 };
  const joints = frag('en1993-8', 'СП РК EN 1993-1-8:2005/2011', '6.2.2', '6.2.2 Соединения на срез');

  it('порог от лучшего: фрагменты намного хуже лучшего отбрасываются', () => {
    const hits = [{ score: 0.79 }, { score: 0.76 }, { score: 0.7 }];
    assert.deepEqual(relevantHits(hits).map((h) => h.score), [0.79, 0.76]);
    assert.deepEqual(relevantHits([]), []);
  });

  it('ссылки в скобках разбираются по одной; без «п.» — не ссылка', () => {
    assert.deepEqual(bracketCitations('Текст [СП РК EN 1993-1-1:2005/2011, п. 6.2.6; СН РК 5.01-02-2013, п. 5.2.2] и [пример]'), [
      'СП РК EN 1993-1-1:2005/2011, п. 6.2.6',
      'СН РК 5.01-02-2013, п. 5.2.2',
    ]);
  });

  it('источник — только то, что в скобках: «см. также СП РК EN 1993-1-8» в тексте не считается', () => {
    const answer = 'Срез проверяют по (6.17) [СП РК EN 1993-1-1:2005/2011, п. 6.2.6]. Соединения — см. СП РК EN 1993-1-8, п. 6.2.2.';
    assert.deepEqual(citedFragments(answer, [shear1, shear2, joints]).map((f) => f.number), [
      'СП РК EN 1993-1-1:2005/2011',
      'СП РК EN 1993-1-1:2005/2011',
    ]);
  });

  it('«EN 1993-1-1» не путается с «EN 1993-1-10»', () => {
    assert.deepEqual(citedFragments('[СП РК EN 1993-1-10:2005/2011, п. 6.2.6]', [shear1]), []);
  });

  it('один пункт в нескольких фрагментах → одна плашка, тексты склеены по страницам', () => {
    const merged = mergeByClause([shear2, joints, shear1]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].page, 12);
    assert.match(merged[0].text, /^6\.2\.6 Срез[\s\S]*…[\s\S]*Продолжение пункта$/);
  });
});

describe('HTTP /api/chat с поиском по нормам (Gemini подменён)', () => {
  const config: Config = { apiKey: 'KEY', model: 'main', fallbackModel: '', port: 0, perMinute: 20, perDay: 100 };

  async function withServer(
    opts: { answer: GeminiResult; index?: NormsIndex | null; vector?: number[]; embedStatus?: number },
    run: (url: string, calls: GeminiRequest[], logs: string[], embeds: { n: number }) => Promise<void>,
  ) {
    const calls: GeminiRequest[] = [];
    const logs: string[] = [];
    const embeds = { n: 0 };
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
        embedQuery: async () => {
          embeds.n++;
          return opts.embedStatus ? { ok: false, status: opts.embedStatus } : { ok: true, vector: opts.vector ?? [1, 0, 0] };
        },
        minScore: 0.5,
      }),
    );
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    try {
      await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/chat`, calls, logs, embeds);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  }
  const ask = (url: string, question: string, history: unknown[] = []) =>
    fetch(url, { method: 'POST', body: JSON.stringify({ question, role: 'student', group: 'РПЗС', history }) });

  it('ответ по фрагментам + источники (документ, пункт, текст); в логе нет вопроса', async () => {
    const answer: GeminiResult = { ok: true, text: 'Проверяют по условию (6.5) [СП РК EN 1993-1-1:2005/2011, п. 6.2.3].' };
    await withServer({ answer }, async (url, calls, logs) => {
      const res = await ask(url, 'Как проверить растянутый элемент?');
      assert.equal(res.status, 200);
      const body = (await res.json()) as { answer: string; sources: { label: string; title: string; text: string; page: number }[] };
      assert.deepEqual(body.sources.map((s) => s.label), ['СП РК EN 1993-1-1:2005/2011, п. 6.2.3']);
      assert.equal(body.sources[0].title, 'Проектирование стальных конструкций');
      assert.match(body.sources[0].text, /Центрально-растянутые/);
      assert.equal(body.sources[0].page, 12);
      assert.match(JSON.stringify(calls[0].contents), /6\.2\.3 Центрально-растянутые/);
      assert.ok(!logs.join('').includes('растянутый'));
    });
  });

  it('пункт из двух фрагментов — один источник; несосланный фрагмент — не источник', async () => {
    const index: NormsIndex = {
      ...INDEX,
      fragments: [
        frag('en1993', 'СП РК EN 1993-1-1:2005/2011', '6.2.6', '6.2.6 Срез, начало'),
        { ...frag('en1993', 'СП РК EN 1993-1-1:2005/2011', '6.2.6', '6.2.6 Срез, продолжение'), page: 13 },
        frag('en1991', 'СП РК EN 1991-1-3:2004/2011', '5.2', '5.2 Схемы'),
      ],
      vectors: new Float32Array([1, 0, 0, 0.99, 0.1, 0, 0.98, 0.15, 0]),
    };
    const answer: GeminiResult = { ok: true, text: 'Срез — по [СП РК EN 1993-1-1:2005/2011, п. 6.2.6].' };
    await withServer({ answer, index }, async (url) => {
      const body = (await (await ask(url, 'Срез балки')).json()) as { sources: { label: string; docId: string; part: string; text: string }[] };
      assert.deepEqual(body.sources.map((s) => s.label), ['СП РК EN 1993-1-1:2005/2011, п. 6.2.6']);
      assert.equal(body.sources[0].docId, 'en1993');
      assert.equal(body.sources[0].part, 'main');
      assert.match(body.sources[0].text, /начало[\s\S]*продолжение/);
    });
  });

  it('ответ без ссылок — источников нет (запасных «первых трёх» больше нет)', async () => {
    await withServer({ answer: { ok: true, text: 'Растянутый элемент проверяют по условию прочности.' } }, async (url) => {
      const body = (await (await ask(url, 'Как проверить растянутый элемент?')).json()) as { sources: unknown[] };
      assert.deepEqual(body.sources, []);
    });
  });

  it('вопрос по расчёту: сводка уходит в Gemini, пункты из хода расчёта добавлены к найденным фрагментам', async () => {
    const calcContext =
      'Стальная балка IPE 300, S275 — не проходит.\nПроверки: Срез — не проходит (105 %): VEd = 700,0 кН.\n' +
      'Ход расчёта: Срез: Vpl,Rd = 664,4 кН [СП РК EN 1993-1-1:2005/2011, п. 6.2.4, стр. 52]';
    const answer: GeminiResult = { ok: true, text: 'Срез не проходит: 105 % [СП РК EN 1993-1-1:2005/2011, п. 6.2.4].' };
    // Вектор «про снег» — по вопросу найдётся только снеговой фрагмент, 6.2.4 добавится из расчёта.
    await withServer({ answer, vector: [0, 1, 0] }, async (url, calls) => {
      const res = await fetch(url, {
        method: 'POST',
        body: JSON.stringify({ question: 'Почему не проходит?', role: 'student', group: 'РПЗС', history: [], calcContext }),
      });
      assert.equal(res.status, 200);
      const sent = JSON.stringify(calls[0].contents);
      assert.match(sent, /Расчёт пользователя \(выполнен приложением по формулам норм; числа бери отсюда как есть/);
      assert.match(sent, /VEd = 700,0 кН/);
      assert.match(sent, /6\.2\.4 Центрально-сжатые элементы/);
      const body = (await res.json()) as { sources: { label: string }[] };
      assert.deepEqual(body.sources.map((s) => s.label), ['СП РК EN 1993-1-1:2005/2011, п. 6.2.4']);
    });
  });

  it('тот же вопрос без расчёта и с расчётом — разные ответы в кэше; расчёт длиннее 3000 знаков — 400', async () => {
    const answer: GeminiResult = { ok: true, text: 'Ответ [СП РК EN 1993-1-1:2005/2011, п. 6.2.3].' };
    await withServer({ answer }, async (url, calls) => {
      const post = (b: object) => fetch(url, { method: 'POST', body: JSON.stringify({ question: 'Как проверить?', role: 'student', group: 'РПЗС', history: [], ...b }) });
      await post({});
      await post({ calcContext: 'Балка, п. 6.2.3' });
      assert.equal(calls.length, 2);
      assert.equal((await post({ calcContext: 'x'.repeat(3001) })).status, 400);
    });
  });

  it('ничего близкого — «ответа нет», Gemini не вызывается', async () => {
    await withServer({ answer: { ok: true, text: 'x' }, vector: [0.1, 0.1, 0.1] }, async (url, calls) => {
      const body = (await (await ask(url, 'Сколько стоит бетон в Алматы?')).json()) as { answer: string; sources: unknown[] };
      assert.ok(body.answer.startsWith(NOT_FOUND_ANSWER));
      assert.deepEqual(body.sources, []);
      assert.equal(calls.length, 0);
    });
  });

  it('Gemini ответил «нет во фрагментах» — без источников', async () => {
    await withServer({ answer: { ok: true, text: `${NOT_FOUND_ANSWER} Поищите в разделе «Нормы».` } }, async (url) => {
      const body = (await (await ask(url, 'Вопрос')).json()) as { sources: unknown[] };
      assert.deepEqual(body.sources, []);
    });
  });

  it('пункт не из фрагментов → ответ скрыт (422)', async () => {
    await withServer({ answer: { ok: true, text: 'Смотрите п. 9.9.9.' } }, async (url) => {
      const res = await ask(url, 'Вопрос');
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'UNVERIFIED');
    });
  });

  it('индекса нет → 503 «поиск недоступен», без ответа (правило 3)', async () => {
    await withServer({ answer: { ok: true, text: 'x' }, index: null }, async (url, calls) => {
      const res = await ask(url, 'Вопрос');
      assert.equal(res.status, 503);
      assert.match(((await res.json()) as { error: { message: string } }).error.message, /index:norms/);
      assert.equal(calls.length, 0);
    });
  });

  it('дневной лимит эмбеддингов → 429 «после 13:00»', async () => {
    await withServer({ answer: { ok: true, text: 'x' }, embedStatus: 429 }, async (url) => {
      const res = await ask(url, 'Вопрос');
      assert.equal(res.status, 429);
      assert.match(((await res.json()) as { error: { message: string } }).error.message, /13:00/);
    });
  });

  it('тот же вопрос с историей — эмбеддинг из кэша (лимит Google не тратится)', async () => {
    const answer: GeminiResult = { ok: true, text: 'Ответ [СП РК EN 1993-1-1:2005/2011, п. 6.2.3].' };
    await withServer({ answer }, async (url, _calls, _logs, embeds) => {
      await ask(url, 'Как проверить растянутый элемент?', [{ role: 'user', text: 'раньше' }]);
      await ask(url, 'как проверить  растянутый элемент?', [{ role: 'user', text: 'ещё' }]);
      assert.equal(embeds.n, 1);
    });
  });
});
