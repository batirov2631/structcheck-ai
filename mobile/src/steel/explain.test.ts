import { describe, expect, it } from 'vitest';

import { checkSteelBeam } from '../core/beam/steelBeam';
import { buildExplainPayload, calcChipLabel, calcContextText, MAX_CALC_CONTEXT, requestExplain } from './explain';
import { parseSteelForm, type SteelForm } from './form';

const FORM: SteelForm = {
  designation: '406×178×74 UB',
  grade: 'S275',
  values: {
    h: '412,8', b: '179,5', tw: '9,5', tf: '16', r: '10,2', A: '94,5', Wpl: '1501',
    Iy: '21500', Wel: '1320', L: '6', qEd: '60', qSls: '40', n: '250',
  },
};
const parsed = parseSteelForm(FORM);
if (!parsed.ok) throw new Error('форма не разобралась');
const result = checkSteelBeam(parsed.input);
const payload = buildExplainPayload(FORM, parsed.input, result, { role: 'student', group: 'Школа строительства · РПЗС' });

/** Настоящая проверка запроса сервера (server/src/explain.ts). Путь — строкой, чтобы tsc приложения не разбирал сервер. */
async function serverParse(body: unknown): Promise<{ ok: boolean }> {
  const path = new URL('../../../server/src/explain.ts', import.meta.url).href;
  const mod = (await import(/* @vite-ignore */ path)) as { parseExplainRequest: (b: unknown) => { ok: boolean } };
  return mod.parseExplainRequest(body);
}

describe('«Объяснить с ИИ»: что уходит на сервер', () => {
  it('сервер принимает запрос приложения (контракт)', async () => {
    expect((await serverParse(payload)).ok).toBe(true);
    // И с перегрузкой по срезу (изгиб «не определяется»):
    const p2 = parseSteelForm({ ...FORM, values: { ...FORM.values, L: '1,4', qEd: '1000' } });
    if (!p2.ok) throw new Error();
    const heavy = buildExplainPayload(FORM, p2.input, checkSteelBeam(p2.input), { role: 'specialist', group: 'РПЗС' });
    expect((await serverParse(heavy)).ok).toBe(true);
  });

  it('итог, проверки с процентами, шаги с пунктами; без «Предварительный расчёт…» (это в приложении)', () => {
    expect(payload.title).toBe('Стальная балка 406×178×74 UB, S275');
    expect(payload.verdict).toBe('ok');
    expect(payload.checks.map((c) => [c.title, c.percent])).toEqual([
      ['Изгиб', 65],
      ['Срез', 27],
      ['Прогиб', 62],
    ]);
    expect(payload.steps.some((s) => s.ref.includes('п. 6.2.5'))).toBe(true);
    expect(payload.inputs).toContainEqual({ label: 'Пролёт L', value: '6 м' });
    expect(payload.notes.join(' ')).not.toContain('Предварительный расчёт');
  });

  it('личных данных нет: только роль и группа', () => {
    const keys = Object.keys(payload).sort();
    expect(keys).toEqual(['checks', 'group', 'inputs', 'notes', 'role', 'steps', 'title', 'verdict']);
  });

  it('сводка для чата — до 3000 знаков, с итогом и пунктами; плашка — коротко', () => {
    const text = calcContextText(payload);
    expect(text.length).toBeLessThanOrEqual(MAX_CALC_CONTEXT);
    expect(text).toMatch(/^Стальная балка 406×178×74 UB, S275 — проходит\./);
    expect(text).toMatch(/Изгиб — проходит \(65 %\)/);
    expect(text).toMatch(/п\. 6\.2\.6/);
    expect(calcChipLabel(payload)).toBe('Балка 406×178×74 UB · S275 · проходит');
  });
});

describe('«Объяснить с ИИ»: ответ сервера', () => {
  const fake = (status: number, body: unknown): typeof fetch =>
    (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it('успех: текст, пометка, источники', async () => {
    const r = await requestExplain(
      'http://x:1',
      payload,
      fake(200, {
        answer: 'Проходит, изгиб 65 %.',
        disclaimer: 'Пересказ ИИ, расчёт выполнен по формулам.',
        sources: [{ label: 'СП РК EN 1993-1-1:2005/2011, п. 6.2.5', docId: 'sp', part: 'main', number: 'СП', title: 'Сталь', edition: null, page: null, text: '6.2.5 …' }],
      }),
    );
    expect(r.ok && r.explanation.disclaimer).toBe('Пересказ ИИ, расчёт выполнен по формулам.');
    expect(r.ok && r.explanation.sources[0].label).toBe('СП РК EN 1993-1-1:2005/2011, п. 6.2.5');
  });

  it('ИИ пересчитал числа (422) — понятное сообщение сервера; старый сервер (404) — «перезапустите»; нет сети', async () => {
    const bad = await requestExplain('http://x:1', payload, fake(422, { error: { code: 'UNVERIFIED_NUMBERS', message: 'ИИ назвал числа, которых нет в расчёте' } }));
    expect(!bad.ok && bad.message).toMatch(/числа, которых нет/);
    const old = await requestExplain('http://x:1', payload, fake(404, {}));
    expect(!old.ok && old.message).toMatch(/Перезапустите npm run dev/);
    const down = await requestExplain('http://x:1', payload, (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch);
    expect(!down.ok && down.message).toMatch(/Сервер ИИ не отвечает/);
  });
});
