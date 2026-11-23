import { describe, expect, it } from 'vitest';

import { UNREACHABLE_MESSAGE } from '../chat/client';
import { askDocument, fetchIndexed, fetchSummary } from './ai-client';

const fake = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('ИИ по документу: связь с сервером', () => {
  it('список проиндексированных', async () => {
    const r = await fetchIndexed('http://x:1', fake(200, { ready: true, documents: [{ docId: 'a' }, { docId: 5 }] }));
    expect(r).toEqual({ ok: true, ready: true, docIds: ['a'] });
  });

  it('пересказ и вопрос уходят без личных данных — только id и вопрос', async () => {
    const bodies: Record<string, unknown>[] = [];
    const urls: string[] = [];
    const spy = (async (u: string, init: RequestInit) => {
      urls.push(u);
      bodies.push(JSON.parse(String(init.body)));
      return new Response('{"summary":"s","answer":"a","sources":[]}', { status: 200 });
    }) as unknown as typeof fetch;
    await fetchSummary('http://h:1', 'doc', spy);
    await askDocument('http://h:1', { docId: 'doc', question: 'вопрос', history: [] }, spy);
    expect(urls).toEqual(['http://h:1/api/norms/summary', 'http://h:1/api/norms/ask']);
    expect(Object.keys(bodies[0])).toEqual(['docId']);
    expect(Object.keys(bodies[1]).sort()).toEqual(['docId', 'history', 'question']);
  });

  it('ответ с источниками; кривые источники отбрасываются', async () => {
    const r = await askDocument(
      'http://x:1',
      { docId: 'd', question: 'q', history: [] },
      fake(200, { answer: 'Ответ [п. 6.2.3]', note: 'n', sources: [{ label: 'п. 6.2.3', text: 'т', page: 4 }, { label: 1 }] }),
    );
    expect(r).toEqual({ ok: true, answer: 'Ответ [п. 6.2.3]', note: 'n', sources: [{ label: 'п. 6.2.3', text: 'т', page: 4 }] });
  });

  it('ошибки: текст сервера с кодом; сервер недоступен; старый сервер без маршрута', async () => {
    expect(await fetchSummary('http://x:1', 'd', fake(422, { error: { code: 'UNVERIFIED', message: 'скрыт' } }))).toEqual({
      ok: false,
      code: 'UNVERIFIED',
      message: 'скрыт',
    });
    const down = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await fetchIndexed('http://x:1', down)).toEqual({ ok: false, message: UNREACHABLE_MESSAGE });
    expect(((await fetchIndexed('http://x:1', fake(404, '<html/>'))) as { message: string }).message).toMatch(/Перезапустите/);
  });
});
