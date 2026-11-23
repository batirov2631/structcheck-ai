import { describe, expect, it } from 'vitest';
import { UNREACHABLE_MESSAGE } from '../chat/client';
import { recognizeText } from './ocr-client';

const photo = { base64: 'AAAA', mimeType: 'image/jpeg' as const };

const fake = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('«Распознать текст»: связь с сервером', () => {
  it('успех — текст', async () => {
    expect(await recognizeText('http://x:1', photo, fake(200, { text: 'Лекция 5' }))).toEqual({ ok: true, text: 'Лекция 5' });
  });

  it('запрос уходит на /api/ocr только с фото', async () => {
    let url = '';
    let body: Record<string, unknown> = {};
    const spy = (async (u: string, init: RequestInit) => {
      url = u;
      body = JSON.parse(String(init.body));
      return new Response('{"text":"x"}', { status: 200 });
    }) as unknown as typeof fetch;
    await recognizeText('http://192.168.1.34:8787', photo, spy);
    expect(url).toBe('http://192.168.1.34:8787/api/ocr');
    expect(Object.keys(body).sort()).toEqual(['imageBase64', 'mimeType']);
  });

  it('сервер недоступен → список, что проверить', async () => {
    const down = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await recognizeText('http://x:1', photo, down)).toEqual({ ok: false, message: UNREACHABLE_MESSAGE });
  });

  it('ошибки сервера — его текст; пустой ответ — ошибка', async () => {
    expect(await recognizeText('http://x:1', photo, fake(422, { error: { message: 'На фото не нашлось текста.' } }))).toEqual({
      ok: false,
      message: 'На фото не нашлось текста.',
    });
    expect((await recognizeText('http://x:1', photo, fake(200, { text: '  ' }))).ok).toBe(false);
  });

  it('старый сервер без /api/ocr → подсказка перезапустить', async () => {
    const r = await recognizeText('http://x:1', photo, fake(404, '<html/>'));
    expect((r as { message: string }).message).toMatch(/Перезапустите npm run dev/);
  });
});
