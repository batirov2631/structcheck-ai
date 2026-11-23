import { describe, expect, it } from 'vitest';
import { UNREACHABLE_MESSAGE } from '../chat/client';
import { extractFromPhoto } from './client';

const payload = {
  imageBase64: 'AAAA',
  mimeType: 'image/jpeg' as const,
  calcId: 'beam-udl',
  calcTitle: 'Балка',
  fields: [{ key: 'L', label: 'Пролёт L', units: ['м', 'мм'] }],
};

const fake = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('распознавание по фото: связь с сервером', () => {
  it('успех — поля', async () => {
    const r = await extractFromPhoto('http://x:1', payload, fake(200, { fields: { L: { value: 6, unit: 'м', confidence: 'high' } } }));
    expect(r).toEqual({ ok: true, fields: { L: { value: 6, unit: 'м', confidence: 'high' } } });
  });

  it('запрос уходит на /api/extract с фото и списком полей', async () => {
    let url = '';
    let body: Record<string, unknown> = {};
    const spy = (async (u: string, init: RequestInit) => {
      url = u;
      body = JSON.parse(String(init.body));
      return new Response('{"fields":{}}', { status: 200 });
    }) as unknown as typeof fetch;
    await extractFromPhoto('http://192.168.1.34:8787', payload, spy);
    expect(url).toBe('http://192.168.1.34:8787/api/extract');
    expect(Object.keys(body).sort()).toEqual(['calcId', 'calcTitle', 'fields', 'imageBase64', 'mimeType']);
  });

  it('сервер недоступен → понятный список, что проверить', async () => {
    const down = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await extractFromPhoto('http://x:1', payload, down)).toEqual({ ok: false, message: UNREACHABLE_MESSAGE });
  });

  it('«не удалось распознать» и «слишком часто» — текст от сервера', async () => {
    expect(
      await extractFromPhoto('http://x:1', payload, fake(422, { error: { code: 'UNREADABLE', message: 'Не удалось распознать…' } })),
    ).toEqual({ ok: false, message: 'Не удалось распознать…' });
    expect(
      await extractFromPhoto('http://x:1', payload, fake(429, { error: { message: 'Слишком часто. Подождите 40 с' } })),
    ).toEqual({ ok: false, message: 'Слишком часто. Подождите 40 с' });
  });

  it('по адресу не наш сервер', async () => {
    const r = await extractFromPhoto('http://x:1', payload, fake(404, '<html/>'));
    expect(r.ok).toBe(false);
    expect((r as { message: string }).message).toMatch(/адрес/);
  });
});
