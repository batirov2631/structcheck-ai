/**
 * Сквозной тест основного сценария КТ 3 (без сети и без телефона):
 * фото эскиза → проверка балки → «Объяснить с ИИ» → вопрос в чат с прикреплённым расчётом → PDF.
 * Поднимается НАСТОЯЩИЙ сервер (server/src/app.ts) на localhost; подменён только Gemini.
 * Приложение ходит к серверу своими клиентами (photo/client, steel/explain, chat/client).
 */

import type { Server } from 'node:http';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { attachCalc, detachCalc, getAttachedCalc } from '../chat/attached-calc';
import { sendChat } from '../chat/client';
import { checkSteelBeam } from '../core/beam/steelBeam';
import { extractFromPhoto } from '../photo/client';
import { buildExplainPayload, calcChipLabel, calcContextText, requestExplain } from './explain';
import { applyExample, applySketch, NTP_EXAMPLES, parseSteelForm, SKETCH_CALC_ID, SKETCH_TITLE, sketchRequestFields } from './form';
import { buildSteelReportHtml } from './report';
import { checkRows } from './summary';

const SP = 'СП РК EN 1993-1-1:2005/2011';
type GeminiReq = { systemPrompt: string; contents: unknown; generationConfig?: { responseSchema?: unknown } };

let server: Server;
let url = '';
const geminiCalls: GeminiReq[] = [];

/** Подменённый Gemini: отвечает по виду запроса (фото / объяснение / чат). */
async function fakeGemini(req: GeminiReq) {
  geminiCalls.push(req);
  if (req.generationConfig?.responseSchema) {
    // Эскиз: «L = 6000 мм, qd = 60 кН/м, qn = 40 кН/м, 406×178×74 UB, сталь С275».
    return {
      ok: true,
      text: JSON.stringify({
        fields: [
          { key: 'L', value: 6000, unit: 'мм', confidence: 'high' },
          { key: 'qEd', value: 60, unit: 'кН/м', confidence: 'high' },
          { key: 'qSls', value: 40, unit: 'кН/м', confidence: 'medium' },
          { key: 'designation', value: null, text: '406×178×74 UB', unit: null, confidence: 'high' },
          { key: 'grade', value: null, text: 'С275', unit: null, confidence: 'high' },
        ],
      }),
    };
  }
  if (req.systemPrompt.includes('объясняешь результат проверки')) {
    return { ok: true, text: `Балка проходит. Самая напряжённая проверка — изгиб, 65 % [${SP}, п. 6.2.5]. Срез — 27 % [${SP}, п. 6.2.6].` };
  }
  return { ok: true, text: `Срез проверяют по условию (6.17): у вас 27 % [${SP}, п. 6.2.6].\nПредварительный ответ, не заменяет проверку инженером и текст нормы.` };
}

beforeAll(async () => {
  // Сервер подключаем строкой-URL, чтобы tsc приложения не разбирал серверный код.
  const imp = (rel: string) => import(/* @vite-ignore */ new URL(rel, import.meta.url).href);
  const { createHandler } = await imp('../../../server/src/app.ts');
  const { createCache } = await imp('../../../server/src/cache.ts');
  const { createRateLimiter } = await imp('../../../server/src/rate-limit.ts');
  const { createServer } = await import('node:http');
  const frag = (clause: string, text: string) => ({ docId: 'sp-rk-en-1993-1-1-2005-2011', number: SP, part: 'main', edition: null, clause, page: null, text });
  const index = {
    model: 'test',
    dims: 1,
    built: '2026-11-25',
    documents: [{ docId: 'sp-rk-en-1993-1-1-2005-2011', number: SP, title: 'Проектирование стальных конструкций', fragments: 4 }],
    fragments: [
      frag('5.5.2', '5.5.2 Классификация'),
      frag('6.2.5', '6.2.5 Изгибаемые элементы'),
      frag('6.2.6', '6.2.6 Элементы, подверженные действию поперечной силы'),
      frag('6.2.8–6.2.9', '6.2.8 Изгиб и поперечная сила'),
    ],
    vectors: new Float32Array([1, 1, 1, 1]),
  };
  server = createServer(
    createHandler({
      config: { apiKey: 'KEY', model: 'main', fallbackModel: '', port: 0, perMinute: 50, perDay: 500 },
      limiter: createRateLimiter(50, 500),
      cache: createCache(),
      callGemini: fakeGemini,
      normsIndex: index,
      embedQuery: async () => ({ ok: true, vector: [1] }),
      minScore: 0.5,
      overloadPauseMs: 0,
      log: () => {},
    }),
  );
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(async () => {
  detachCalc();
  await new Promise<void>((r) => server.close(() => r()));
});

describe('сквозной путь: эскиз → проверка → объяснение → вопрос → PDF', () => {
  it('весь путь', async () => {
    // 1. Фото эскиза → поля с пометкой «проверьте». Сечение — из примера 20 НТП + Iy, Wel вручную.
    const extracted = await extractFromPhoto(url, {
      imageBase64: 'A'.repeat(400),
      mimeType: 'image/jpeg',
      calcId: SKETCH_CALC_ID,
      calcTitle: SKETCH_TITLE,
      fields: sketchRequestFields(),
    });
    expect(extracted.ok).toBe(true);
    if (!extracted.ok) return;
    const section = applyExample(NTP_EXAMPLES.find((e) => e.id === 'ntp-20')!);
    const withManual = { ...section, values: { ...section.values, Iy: '21500', Wel: '1320', n: '250' } };
    const sketch = applySketch(withManual, extracted.fields);
    expect(sketch.status).toEqual({ L: 'filled', qEd: 'filled', qSls: 'filled', designation: 'filled', grade: 'filled' });
    expect(sketch.form.values.L).toBe('6');
    expect(sketch.form.grade).toBe('S275'); // «С275» кириллицей распознано как S275

    // 2. Проверка балки (считает код).
    const parsed = parseSteelForm(sketch.form);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const result = checkSteelBeam(parsed.input);
    expect(result.verdict).toBe('ok');
    expect(checkRows(result).map((r) => r.percent)).toEqual([65, 27, 62]);

    // 3. «Объяснить с ИИ»: сервер берёт пункты из хода расчёта, проверяет числа и пункты.
    const payload = buildExplainPayload(sketch.form, parsed.input, result, { role: 'student', group: 'Школа строительства · РПЗС' });
    const explained = await requestExplain(url, payload);
    expect(explained.ok).toBe(true);
    if (!explained.ok) return;
    expect(explained.explanation.disclaimer).toBe('Пересказ ИИ, расчёт выполнен по формулам.');
    // Источники — в порядке хода расчёта (срез считается раньше изгиба).
    expect(explained.explanation.sources.map((s) => s.label)).toEqual([`${SP}, п. 6.2.6`, `${SP}, п. 6.2.5`]);
    const explainReq = geminiCalls.find((c) => c.systemPrompt.includes('объясняешь результат проверки'))!;
    expect(JSON.stringify(explainReq.contents)).toMatch(/6\.2\.5 Изгибаемые элементы/);
    expect(JSON.stringify(explainReq.contents)).not.toMatch(/Kenny|ФИО/);

    // 4. «Задать вопрос по этому расчёту»: плашка в чате, сводка уходит с вопросом.
    attachCalc({ label: calcChipLabel(payload), context: calcContextText(payload) });
    expect(getAttachedCalc()?.label).toBe('Балка 406×178×74 UB · S275 · проходит');
    const chat = await sendChat(url, {
      question: 'Почему срез проходит с запасом?',
      role: 'student',
      group: 'Школа строительства · РПЗС',
      history: [],
      calcContext: getAttachedCalc()!.context,
    });
    expect(chat.ok).toBe(true);
    if (!chat.ok) return;
    expect(chat.sources.map((s) => s.label)).toEqual([`${SP}, п. 6.2.6`]);
    const chatReq = geminiCalls[geminiCalls.length - 1];
    expect(JSON.stringify(chatReq.contents)).toMatch(/Расчёт пользователя/);
    expect(JSON.stringify(chatReq.contents)).toMatch(/Изгиб — проходит \(65 %\)/);
    detachCalc();
    expect(getAttachedCalc()).toBeNull();

    // 5. PDF: проверки, ход расчёта с пунктами, объяснение ИИ с источниками, отметки «по фото», предупреждение.
    const html = buildSteelReportHtml({
      form: sketch.form,
      input: parsed.input,
      result,
      fromPhoto: Object.keys(sketch.status),
      date: new Date(2026, 10, 25),
      explanation: explained.explanation,
    });
    expect(html).toContain('65 %');
    expect(html).toContain(`${SP}, п. 6.2.5`);
    expect(html).toContain('<h2>Объяснение ИИ</h2>');
    expect(html).toContain('Пересказ ИИ, расчёт выполнен по формулам.');
    expect(html).toContain('📷 распознано по фото');
    expect(html).toContain('Предварительный расчёт, не заменяет проверку инженером.');
  });
});
