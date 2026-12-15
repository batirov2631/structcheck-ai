import { describe, expect, it } from 'vitest';
import {
  checkHealth,
  GENERAL_NOTICE,
  generalModeUnsupported,
  historyForRequest,
  normalizeServerUrl,
  NOT_FOUND_TEXT,
  secondsUntilNextSend,
  sendChat,
  UNREACHABLE_MESSAGE,
  warmUpServer,
} from './client';

const payload = { question: 'Вопрос', role: 'student' as const, group: 'Школа строительства · РПЗС', history: [] };

function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as unknown as typeof fetch;
}

describe('адрес сервера', () => {
  it.each([
    ['192.168.1.34', 'http://192.168.1.34:8787'],
    ['192.168.1.34:8787', 'http://192.168.1.34:8787'],
    [' http://172.20.10.2:8787/ ', 'http://172.20.10.2:8787'],
    ['HTTP://laptop.local:9000', 'http://laptop.local:9000'],
  ])('«%s» → %s', (input, expected) => {
    expect(normalizeServerUrl(input)).toEqual({ ok: true, url: expected });
  });

  it.each([
    ['', 'Введите адрес сервера'],
    ['192.168.1.34/api', 'Адрес вида http://192.168.1.34:8787'],
    ['мой ноутбук', 'Адрес вида http://192.168.1.34:8787'],
    ['192.168.1.34:99999', 'Порт — число от 1 до 65535'],
  ])('«%s» — ошибка', (input, error) => {
    expect(normalizeServerUrl(input)).toEqual({ ok: false, error });
  });
});

describe('вопрос серверу', () => {
  it('ответ получен', async () => {
    const r = await sendChat('http://x:1', payload, fakeFetch(200, { answer: 'Ответ', cached: true }));
    expect(r).toEqual({ ok: true, answer: 'Ответ', cached: true, sources: [] });
  });

  it('источники ответа: документ, пункт, текст; кривые записи отбрасываются', async () => {
    const sources = [
      {
        label: 'СП РК EN 1993-1-1:2005/2011, п. 6.2.3',
        docId: 'sp-rk-en-1993-1-1-2005-2011',
        part: 'main',
        number: 'СП РК EN 1993-1-1:2005/2011',
        title: 'Сталь',
        edition: 'изм. 2021',
        page: null,
        text: '6.2.3 …',
      },
      { label: 5 },
    ];
    const r = await sendChat('http://x:1', payload, fakeFetch(200, { answer: 'Ответ', sources }));
    expect(r.ok && r.sources).toEqual([sources[0]]);
  });

  it('запрос уходит на /api/chat, в нём вопрос, роль и группа — и ничего лишнего', async () => {
    let url = '';
    let body: Record<string, unknown> = {};
    const spy = (async (u: string, init: RequestInit) => {
      url = u;
      body = JSON.parse(String(init.body));
      return new Response('{"answer":"ok"}', { status: 200 });
    }) as unknown as typeof fetch;
    await sendChat('http://192.168.1.34:8787', payload, spy);
    expect(url).toBe('http://192.168.1.34:8787/api/chat');
    expect(Object.keys(body).sort()).toEqual(['group', 'history', 'question', 'role']);
  });

  it('сервер не запущен / нет сети → понятный список, что проверить', async () => {
    const down = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    expect(await sendChat('http://x:1', payload, down)).toEqual({
      ok: false,
      kind: 'unreachable',
      message: UNREACHABLE_MESSAGE,
    });
  });

  it('ключ не задан → текст ошибки от сервера', async () => {
    const r = await sendChat(
      'http://x:1',
      payload,
      fakeFetch(503, { error: { code: 'NO_KEY', message: 'Ключ Gemini не задан. Впишите…' } }),
    );
    expect(r).toEqual({ ok: false, kind: 'server', code: 'NO_KEY', message: 'Ключ Gemini не задан. Впишите…' });
  });

  it('по адресу не наш сервер (HTML вместо JSON)', async () => {
    const r = await sendChat('http://x:1', payload, fakeFetch(404, '<html>Not found</html>'));
    expect(r).toMatchObject({ ok: false, kind: 'server' });
    expect((r as { message: string }).message).toMatch(/Проверьте адрес/);
  });

  it('пустой ответ', async () => {
    expect(await sendChat('http://x:1', payload, fakeFetch(200, { answer: '  ' }))).toMatchObject({
      ok: false,
      kind: 'server',
    });
  });
});

describe('проверка связи', () => {
  it('сервер работает, ключ задан', async () => {
    expect(await checkHealth('http://x:1', fakeFetch(200, { ok: true, model: 'gemini-3.8-flash', hasKey: true }))).toEqual({
      ok: true,
      model: 'gemini-3.8-flash',
      hasKey: true,
    });
  });

  it('по адресу что-то другое', async () => {
    expect(await checkHealth('http://x:1', fakeFetch(200, '<html/>'))).toMatchObject({ ok: false });
  });
});

describe('пауза между вопросами и история', () => {
  it('3 секунды между вопросами', () => {
    expect(secondsUntilNextSend(null, 1000)).toBe(0);
    expect(secondsUntilNextSend(10_000, 10_500)).toBe(3);
    expect(secondsUntilNextSend(10_000, 12_100)).toBe(1);
    expect(secondsUntilNextSend(10_000, 13_000)).toBe(0);
  });

  it('в историю для сервера не попадают ошибки, берутся последние реплики', () => {
    const msgs = [
      { role: 'user' as const, text: 'в1' },
      { role: 'error' as const, text: 'сервер не отвечает' },
      { role: 'user' as const, text: 'в1' },
      { role: 'assistant' as const, text: 'о1' },
      { role: 'user' as const, text: 'в2' },
    ];
    expect(historyForRequest(msgs, 3)).toEqual([
      { role: 'user', text: 'в1' },
      { role: 'assistant', text: 'о1' },
      { role: 'user', text: 'в2' },
    ]);
  });
});

describe('тихое пробуждение сервера', () => {
  it('один GET /api/health; ошибка сети не выбрасывается', async () => {
    const calls: string[] = [];
    const ok = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      return new Response('{}');
    }) as unknown as typeof fetch;
    await warmUpServer('https://x.onrender.com', ok);
    expect(calls).toEqual(['GET https://x.onrender.com/api/health']);

    const fail = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(warmUpServer('https://x.onrender.com', fail)).resolves.toBeUndefined();
  });
});

describe('режимы чата: «По нормам» и «Любой вопрос»', () => {
  it('режим уходит на сервер полем mode', async () => {
    let body: Record<string, unknown> = {};
    const spy = (async (_u: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response('{"answer":"ok","mode":"general"}', { status: 200 });
    }) as unknown as typeof fetch;
    const r = await sendChat('http://x:1', { ...payload, mode: 'general' }, spy);
    expect(body.mode).toBe('general');
    expect(r).toMatchObject({ ok: true, mode: 'general' });
    expect(r.ok && r.notFound).toBeFalsy();
  });

  it('отказ «По нормам»: признак notFound от сервера или (старый сервер) по тексту отказа', async () => {
    const byFlag = await sendChat('http://x:1', payload, fakeFetch(200, { answer: 'Нет.', mode: 'norms', notFound: true }));
    expect(byFlag.ok && byFlag.notFound).toBe(true);
    const byText = await sendChat('http://x:1', payload, fakeFetch(200, { answer: `${NOT_FOUND_TEXT}. Поищите в «Нормах».` }));
    expect(byText.ok && byText.notFound).toBe(true);
    const answered = await sendChat('http://x:1', payload, fakeFetch(200, { answer: 'По п. 6.2.3 …', mode: 'norms', notFound: false }));
    expect(answered.ok && answered.notFound).toBeFalsy();
  });

  it('в историю идут только реплики своего режима (без режима — «По нормам»)', () => {
    const msgs = [
      { role: 'user' as const, text: 'н1' },
      { role: 'assistant' as const, text: 'но1' },
      { role: 'user' as const, text: 'л1', mode: 'general' as const },
      { role: 'assistant' as const, text: 'ло1', mode: 'general' as const },
      { role: 'user' as const, text: 'н2', mode: 'norms' as const },
    ];
    expect(historyForRequest(msgs, 6, 'general').map((m) => m.text)).toEqual(['л1', 'ло1']);
    expect(historyForRequest(msgs, 6, 'norms').map((m) => m.text)).toEqual(['н1', 'но1', 'н2']);
    expect(historyForRequest(msgs, 6)).toHaveLength(5);
  });

  it('плашка «Любой вопрос» — текст автора', () => {
    expect(GENERAL_NOTICE).toBe('Общий ответ, не по нормам РК. Может содержать ошибки');
  });
});

describe('старый сервер без режима «Любой вопрос»', () => {
  it('ответ без mode на вопрос «Любой вопрос» не показывается как общий', () => {
    const old = { ok: true as const, answer: 'По п. 6.2.3 …', cached: false, sources: [] };
    expect(generalModeUnsupported(old, 'general')).toBe(true);
    expect(generalModeUnsupported({ ...old, mode: 'general' as const }, 'general')).toBe(false);
    expect(generalModeUnsupported(old, 'norms')).toBe(false);
  });
});
