import { describe, expect, it } from 'vitest';

import { attachCalc, detachCalc, getAttachedCalc, subscribeAttachedCalc } from './attached-calc';
import { sendChat } from './client';

describe('расчёт, прикреплённый к чату', () => {
  it('прикрепить → есть, подписчики узнают; отвязать → нет', () => {
    let changes = 0;
    const unsubscribe = subscribeAttachedCalc(() => changes++);
    attachCalc({ label: 'Балка 30Б1 · S275 · проходит', context: 'Стальная балка 30Б1, S275 — проходит.' });
    expect(getAttachedCalc()?.label).toBe('Балка 30Б1 · S275 · проходит');
    detachCalc();
    expect(getAttachedCalc()).toBeNull();
    detachCalc(); // повторное «отвязать» — без лишних уведомлений
    expect(changes).toBe(2);
    unsubscribe();
  });

  it('сводка расчёта уходит вместе с вопросом в calcContext; без расчёта поля нет', async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchFn = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ answer: 'Ответ' }), { status: 200 });
    }) as unknown as typeof fetch;
    const base = { question: 'Почему?', role: 'student' as const, group: 'РПЗС', history: [] };
    await sendChat('http://x:1', { ...base, calcContext: 'Балка — не проходит по срезу.' }, fetchFn);
    await sendChat('http://x:1', base, fetchFn);
    expect(bodies[0].calcContext).toBe('Балка — не проходит по срезу.');
    expect('calcContext' in bodies[1]).toBe(false);
  });
});
