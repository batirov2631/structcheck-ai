import { describe, expect, it } from 'vitest';

import { parseMathPhotoBody, recognizeMathPhoto, solveMath, solveWithAi } from './math-photo-client';

const fake = (status: number, body: unknown, seen: { url?: string; body?: string }[] = []): typeof fetch =>
  (async (url: string, init?: RequestInit) => {
    seen.push({ url, body: String(init?.body ?? '') });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;

const PHOTO = { imageBase64: 'A'.repeat(200), mimeType: 'image/jpeg' as const };

describe('калькулятор с фото: ответ сервера', () => {
  it('выражение, уравнение, задача', () => {
    expect(parseMathPhotoBody({ expression: '2*(3+4)', type: 'expression', readable: true })).toEqual({
      ok: true,
      readable: true,
      expression: '2*(3+4)',
      type: 'expression',
    });
    expect(parseMathPhotoBody({ expression: 'x+2=5', type: 'equation', readable: true })).toMatchObject({ type: 'equation' });
    expect(parseMathPhotoBody({ expression: 'что-то', type: 'странное', readable: true })).toMatchObject({ type: 'other' });
  });

  it('не читается, пусто, мусор — «не удалось распознать»', () => {
    expect(parseMathPhotoBody({ expression: '1+1', type: 'expression', readable: false })).toEqual({ ok: true, readable: false });
    expect(parseMathPhotoBody({ expression: ' ', type: 'expression', readable: true })).toEqual({ ok: true, readable: false });
    expect(parseMathPhotoBody(null)).toEqual({ ok: true, readable: false });
    expect(parseMathPhotoBody('42')).toEqual({ ok: true, readable: false });
  });

  it('запрос уходит на /api/math-photo; ошибки сервера — понятными словами', async () => {
    const seen: { url?: string; body?: string }[] = [];
    const ok = await recognizeMathPhoto('http://x:1', PHOTO, fake(200, { expression: '5+5', type: 'expression', readable: true }, seen));
    expect(ok).toMatchObject({ readable: true, expression: '5+5' });
    expect(seen[0].url).toBe('http://x:1/api/math-photo');
    expect(await recognizeMathPhoto('http://x:1', PHOTO, fake(422, { error: { code: 'UNREADABLE', message: '…' } }))).toEqual({ ok: true, readable: false });
    expect(await recognizeMathPhoto('http://x:1', PHOTO, fake(429, { error: { code: 'RATE', message: 'Слишком много фото' } }))).toEqual({
      ok: false,
      message: 'Слишком много фото',
    });
    expect((await recognizeMathPhoto('http://x:1', PHOTO, fake(404, {}))).ok).toBe(false);
  });

  it('«Решить с ИИ» — режим «Любой вопрос», без истории', async () => {
    const seen: { url?: string; body?: string }[] = [];
    await solveWithAi('http://x:1', '2x+3=7', { role: 'student', group: 'РПЗС' }, fake(200, { answer: 'x = 2', mode: 'general' }, seen));
    expect(seen[0].url).toBe('http://x:1/api/chat');
    const body = JSON.parse(seen[0].body ?? '{}');
    expect(body.mode).toBe('general');
    expect(body.history).toEqual([]);
    expect(body.question).toContain('2x+3=7');
  });
});

describe('решение по фото: /api/math-solve', () => {
  it('ответ сервера → шаги и итог; запрос — пример и тип', async () => {
    const seen: { url?: string; body?: string }[] = [];
    const r = await solveMath(
      'http://s',
      { problem: '2x+3=11', type: 'equation' },
      fake(200, { steps: ['2x = 8', 'x = 4'], answer: { kind: 'roots', variable: 'x', values: [4] }, model: 'm' }, seen),
    );
    expect(r).toEqual({ ok: true, solution: { steps: ['2x = 8', 'x = 4'], answer: { kind: 'roots', variable: 'x', values: [4] } } });
    expect(seen[0].url).toBe('http://s/api/math-solve');
    expect(JSON.parse(seen[0].body!)).toEqual({ problem: '2x+3=11', type: 'equation' });
  });

  it('ответ не по форме, старый сервер, ошибка — понятные сообщения', async () => {
    expect(await solveMath('http://s', { problem: '1+1', type: 'expression' }, fake(200, { steps: [] }))).toEqual({
      ok: false,
      message: 'ИИ ответил не по форме. Попробуйте ещё раз.',
    });
    const old = await solveMath('http://s', { problem: '1+1', type: 'expression' }, fake(404, {}));
    expect(old.ok === false && old.message).toMatch(/старой версии/);
    const busy = await solveMath('http://s', { problem: '1+1', type: 'expression' }, fake(503, { error: { code: 'OVERLOADED', message: 'Gemini перегружен' } }));
    expect(busy).toEqual({ ok: false, message: 'Gemini перегружен' });
  });
});
