// Тесты распознавания по фото: node --test. Настоящих запросов к Google здесь нет.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import {
  buildExtractContents,
  buildExtractPrompt,
  EXTRACT_GENERATION_CONFIG,
  matchUnit,
  MAX_IMAGE_BASE64,
  normalizeUnit,
  parseExtractRequest,
  parseExtractResponse,
  type ExtractFieldSpec,
} from './extract.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import { createRateLimiter } from './rate-limit.ts';

const BEAM_FIELDS: ExtractFieldSpec[] = [
  { key: 'q', label: 'Нагрузка q', units: ['кН/м', 'Н/м', 'кгс/м', 'тс/м'] },
  { key: 'L', label: 'Пролёт L', units: ['м', 'см', 'мм'] },
  { key: 'E', label: 'Модуль упругости E', units: ['МПа', 'Н/мм²', 'ГПа', 'кгс/см²'] },
  { key: 'I', label: 'Момент инерции I', units: ['см⁴', 'мм⁴', 'м⁴'] },
];

const IMAGE = 'A'.repeat(500); // «картинка» для тестов — только формат base64
const request = { imageBase64: IMAGE, mimeType: 'image/jpeg', calcId: 'beam-udl', calcTitle: 'Балка', fields: BEAM_FIELDS };

describe('проверка запроса /api/extract', () => {
  it('нормальный запрос', () => {
    const r = parseExtractRequest(request);
    assert.equal(r.ok, true);
  });

  it('нет фото, слишком большое, не JPEG/PNG, неизвестный расчёт, нет полей', () => {
    assert.equal(parseExtractRequest({ ...request, imageBase64: '' }).ok, false);
    assert.match(
      (parseExtractRequest({ ...request, imageBase64: 'A'.repeat(MAX_IMAGE_BASE64 + 1) }) as { message: string }).message,
      /слишком большое/,
    );
    assert.equal(parseExtractRequest({ ...request, mimeType: 'image/gif' }).ok, false);
    assert.equal(parseExtractRequest({ ...request, calcId: '../etc' }).ok, false);
    assert.equal(parseExtractRequest({ ...request, fields: [] }).ok, false);
    assert.equal(parseExtractRequest({ ...request, fields: [{ key: 'L', label: 'x', units: [] }] }).ok, false);
  });
});

describe('инструкция для Gemini', () => {
  it('просит строгий JSON, не угадывать, единицы как на фото; перечислены все поля', () => {
    const p = buildExtractPrompt(request);
    assert.match(p, /Ничего не придумывай/);
    assert.match(p, /без пересчёта единиц/);
    assert.match(p, /только JSON/);
    for (const f of BEAM_FIELDS) assert.ok(p.includes(`"${f.key}"`));
  });

  it('картинка уходит в inlineData, ответ — JSON по схеме, температура 0', () => {
    const contents = buildExtractContents({ ...request, mimeType: 'image/jpeg' } as never);
    assert.deepEqual(contents[0].parts[0], { inlineData: { mimeType: 'image/jpeg', data: IMAGE } });
    assert.equal(EXTRACT_GENERATION_CONFIG.responseMimeType, 'application/json');
    assert.equal(EXTRACT_GENERATION_CONFIG.temperature, 0);
  });
});

describe('единицы', () => {
  it('латиница, пробелы, степени — к одному виду', () => {
    assert.equal(normalizeUnit('kN/m'), normalizeUnit('кН/м'));
    assert.equal(normalizeUnit('кН / м'), normalizeUnit('кН/м'));
    assert.equal(normalizeUnit('mm'), normalizeUnit('мм'));
    assert.equal(normalizeUnit('cm^4'), normalizeUnit('см⁴'));
    assert.equal(normalizeUnit('т/м'), normalizeUnit('тс/м'));
    assert.equal(normalizeUnit('MPa'), normalizeUnit('МПа'));
  });

  it('единица с фото → единица поля; чужая — null', () => {
    assert.equal(matchUnit('kN/m', BEAM_FIELDS[0].units), 'кН/м');
    assert.equal(matchUnit('мм', BEAM_FIELDS[1].units), 'мм');
    assert.equal(matchUnit('cm4', BEAM_FIELDS[3].units), 'см⁴');
    assert.equal(matchUnit('кг', BEAM_FIELDS[0].units), null);
    assert.equal(matchUnit(null, BEAM_FIELDS[0].units), null);
  });
});

describe('разбор ответа модели', () => {
  it('правильный ответ', () => {
    const text = JSON.stringify({
      fields: [
        { key: 'q', value: 10, unit: 'кН/м', confidence: 'high' },
        { key: 'L', value: 6, unit: 'м', confidence: 'high' },
        { key: 'E', value: null, unit: null, confidence: 'low' },
        { key: 'I', value: null, unit: null, confidence: 'low' },
      ],
    });
    assert.deepEqual(parseExtractResponse(text, BEAM_FIELDS), {
      q: { value: 10, unit: 'кН/м', confidence: 'high' },
      L: { value: 6, unit: 'м', confidence: 'high' },
      E: { value: null, unit: null, confidence: 'low' },
      I: { value: null, unit: null, confidence: 'low' },
    });
  });

  it('ответ в обёртке ```json; лишнее поле отброшено; пропущенные поля — пусто', () => {
    const text = '```json\n{"fields":[{"key":"L","value":6000,"unit":"mm","confidence":"medium"},{"key":"X","value":1,"unit":"м","confidence":"high"}]}\n```';
    const r = parseExtractResponse(text, BEAM_FIELDS)!;
    assert.deepEqual(r.L, { value: 6000, unit: 'мм', confidence: 'medium' });
    assert.equal('X' in r, false);
    assert.deepEqual(r.q, { value: null, unit: null, confidence: 'low' });
  });

  it('число строкой «2,5» понимается; не число — пусто; неизвестная единица — без единицы', () => {
    const text = JSON.stringify({
      fields: [
        { key: 'q', value: '2,5', unit: 'тс/м', confidence: 'high' },
        { key: 'L', value: 'шесть', unit: 'м', confidence: 'high' },
        { key: 'E', value: 210, unit: 'попугаев', confidence: 'high' },
      ],
    });
    const r = parseExtractResponse(text, BEAM_FIELDS)!;
    assert.deepEqual(r.q, { value: 2.5, unit: 'тс/м', confidence: 'high' });
    assert.deepEqual(r.L, { value: null, unit: null, confidence: 'low' });
    assert.deepEqual(r.E, { value: 210, unit: null, confidence: 'high' });
  });

  it('не JSON или без fields → null', () => {
    assert.equal(parseExtractResponse('Я вижу балку', BEAM_FIELDS), null);
    assert.equal(parseExtractResponse('{"a":1}', BEAM_FIELDS), null);
  });
});

describe('текстовые поля (обозначение профиля, марка стали)', () => {
  const STEEL_FIELDS: ExtractFieldSpec[] = [
    { key: 'L', label: 'Пролёт L', units: ['м', 'мм'] },
    { key: 'designation', label: 'Обозначение профиля', units: [], kind: 'text' },
    { key: 'grade', label: 'Марка стали', units: [], kind: 'text', options: ['S235', 'S275', 'S355'] },
  ];

  it('запрос с текстовыми полями принимается; options у числа — нельзя', () => {
    const body = { imageBase64: 'A'.repeat(200), mimeType: 'image/jpeg', calcId: 'steel-beam-sketch', calcTitle: 'Балка', fields: STEEL_FIELDS };
    assert.equal(parseExtractRequest(body).ok, true);
    const bad = { ...body, fields: [{ key: 'L', label: 'L', units: ['м'], options: ['x'] }] };
    assert.equal(parseExtractRequest(bad).ok, false);
  });

  it('инструкция: текст — в "text"; список марок; одна нагрузка без пометки — low', () => {
    const p = buildExtractPrompt({ calcTitle: 'Балка', fields: STEEL_FIELDS });
    assert.match(p, /"designation".*верни его в "text"/);
    assert.match(p, /только одно из: S235, S275, S355/);
    assert.match(p, /без пометки «расчётная» или «нормативная»/);
  });

  it('обозначение — как на фото; марка — только из списка («С 275» кириллицей → S275; «Ст3» → пусто)', () => {
    const r = parseExtractResponse(
      JSON.stringify({
        fields: [
          { key: 'L', value: 6, unit: 'м', confidence: 'high' },
          { key: 'designation', value: null, text: '  30Б1 ', unit: null, confidence: 'medium' },
          { key: 'grade', value: null, text: 'С 275', unit: null, confidence: 'high' },
        ],
      }),
      STEEL_FIELDS,
    )!;
    assert.deepEqual(r.designation, { value: null, text: '30Б1', unit: null, confidence: 'medium' });
    assert.equal(r.grade.text, 'S275');
    const r2 = parseExtractResponse(
      JSON.stringify({ fields: [{ key: 'grade', value: null, text: 'Ст3', unit: null, confidence: 'high' }] }),
      STEEL_FIELDS,
    )!;
    assert.deepEqual(r2.grade, { value: null, text: null, unit: null, confidence: 'low' });
  });

  it('текст без разметки и не длиннее 40 знаков', () => {
    const r = parseExtractResponse(
      JSON.stringify({ fields: [{ key: 'designation', text: '<b>IPE 300</b>' + 'x'.repeat(60), confidence: 'high' }] }),
      STEEL_FIELDS,
    )!;
    assert.ok(!r.designation.text!.includes('<'));
    assert.equal(r.designation.text!.length, 40);
  });
});

describe('HTTP /api/extract (Gemini подменён)', () => {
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
      await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/extract`, calls, logs);
    } finally {
      await new Promise<void>((r) => s.close(() => r()));
    }
  }

  const post = (url: string, b: unknown) => fetch(url, { method: 'POST', body: JSON.stringify(b) });
  const good: GeminiResult = {
    ok: true,
    text: JSON.stringify({ fields: [{ key: 'L', value: 6, unit: 'м', confidence: 'high' }] }),
  };

  it('успех: поля, картинка и схема ушли в Gemini, в логе нет картинки', async () => {
    await withServer(good, async (url, calls, logs) => {
      const res = await post(url, request);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { fields: Record<string, unknown> };
      assert.deepEqual(body.fields.L, { value: 6, unit: 'м', confidence: 'high' });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].generationConfig?.responseMimeType, 'application/json');
      assert.ok(JSON.stringify(calls[0].contents).includes(IMAGE));
      assert.ok(!logs.join('').includes(IMAGE));
    });
  });

  it('третье фото за минуту → 429 «Слишком часто»', async () => {
    await withServer(good, async (url) => {
      assert.equal((await post(url, request)).status, 200);
      assert.equal((await post(url, request)).status, 200);
      const third = await post(url, request);
      assert.equal(third.status, 429);
      assert.match(((await third.json()) as { error: { message: string } }).error.message, /Подождите/);
    });
  });

  it('модель вернула не JSON → 422 «не удалось распознать»', async () => {
    await withServer({ ok: true, text: 'Это балка' }, async (url) => {
      const res = await post(url, request);
      assert.equal(res.status, 422);
      assert.match(((await res.json()) as { error: { message: string } }).error.message, /Не удалось распознать/);
    });
  });

  it('все поля пустые → 422 «не нашлось значений»', async () => {
    const empty = { ok: true as const, text: JSON.stringify({ fields: [{ key: 'L', value: null, unit: null, confidence: 'low' }] }) };
    await withServer(empty, async (url) => {
      const res = await post(url, request);
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'NOTHING_FOUND');
    });
  });

  it('плохой запрос → 400, без обращения к Gemini', async () => {
    await withServer(good, async (url, calls) => {
      assert.equal((await post(url, { ...request, fields: [] })).status, 400);
      assert.equal(calls.length, 0);
    });
  });
});
