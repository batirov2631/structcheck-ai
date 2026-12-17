import { afterEach, describe, expect, it } from 'vitest';

import { checkAccessCode, normalizeServerUrl } from '../chat/client';
import { resolveServerAddress, webServerUrl } from '../chat/server-address';
import { accessHeaders, setAccessState } from './access-store';
import { aiTimeoutMs, apiFetchWith, isServerWaking, looksAsleep, RETRY_PAUSE_MS, WAKE_LIMIT_MS } from './fetch';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const html = (status: number) => new Response('<html>Render: service waking up</html>', { status, headers: { 'Content-Type': 'text/html' } });

/** Поддельные часы: sleep двигает время вперёд, без настоящего ожидания. */
function fakeClock() {
  let t = 0;
  const sleeps: number[] = [];
  return {
    now: () => t,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      t += ms;
    },
    sleeps,
  };
}

afterEach(() => setAccessState({ accessCode: '', deviceId: '' }));

describe('сервер в интернете засыпает: «Сервер ИИ запускается…» и повтор', () => {
  it('спит (нет ответа, потом 503-HTML Render) → повторяем; проснулся → ответ; баннер снимается', async () => {
    const clock = fakeClock();
    const answers: (() => Response)[] = [
      () => {
        throw new TypeError('Failed to fetch');
      },
      () => html(503),
      () => json(200, { answer: 'Ответ' }),
    ];
    let wakingSeen = false;
    const fetchFn = (async () => {
      if (answers.length < 3) wakingSeen ||= isServerWaking();
      return answers.shift()!();
    }) as unknown as typeof fetch;
    const res = await apiFetchWith({ fetchFn, ...clock }, 'https://srv.onrender.com/api/chat', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(clock.sleeps).toEqual([RETRY_PAUSE_MS, RETRY_PAUSE_MS]);
    expect(wakingSeen).toBe(true);
    expect(isServerWaking()).toBe(false);
  });

  it('ошибка НАШЕГО сервера (JSON, например «Gemini перегружен» 503) — не повторяем', async () => {
    const clock = fakeClock();
    let calls = 0;
    const fetchFn = (async () => {
      calls++;
      return json(503, { error: { code: 'OVERLOADED', message: 'Gemini перегружен' } });
    }) as unknown as typeof fetch;
    const res = await apiFetchWith({ fetchFn, ...clock }, 'https://srv.onrender.com/api/chat');
    expect(res.status).toBe(503);
    expect(calls).toBe(1);
  });

  it('не проснулся за 90 с — сдаёмся: последняя ошибка уходит клиенту («сервер не отвечает»)', async () => {
    const clock = fakeClock();
    const fetchFn = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(apiFetchWith({ fetchFn, ...clock }, 'https://srv.onrender.com/api/chat')).rejects.toThrow('Failed to fetch');
    expect(clock.now()).toBeLessThanOrEqual(WAKE_LIMIT_MS);
    expect(isServerWaking()).toBe(false);
  });

  it('ноутбук (http://) не засыпает: без повторов', async () => {
    const clock = fakeClock();
    const fetchFn = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(apiFetchWith({ fetchFn, ...clock }, 'http://172.20.10.2:8787/api/chat')).rejects.toThrow();
    expect(clock.sleeps).toEqual([]);
  });

  it('признаки сна: 502/503/504 без JSON и HTML-страница; JSON — никогда', () => {
    expect(looksAsleep(html(200))).toBe(true);
    expect(looksAsleep(new Response('', { status: 502 }))).toBe(true);
    expect(looksAsleep(json(503, {}))).toBe(false);
    expect(looksAsleep(json(200, {}))).toBe(false);
  });

  it('таймаут ответа ИИ: интернет — 170 с (пробуждение + две модели), ноутбук — 85 с', () => {
    expect(aiTimeoutMs('https://srv.onrender.com')).toBe(170_000);
    expect(aiTimeoutMs('http://172.20.10.2:8787')).toBe(85_000);
  });
});

describe('код доступа и номер устройства', () => {
  it('уходят в заголовках; пустые не отправляются; явный заголовок важнее сохранённого', async () => {
    let sent: Record<string, string> = {};
    const fetchFn = (async (_u: string, init: RequestInit) => {
      sent = init.headers as Record<string, string>;
      return json(200, {});
    }) as unknown as typeof fetch;
    const clock = fakeClock();
    expect(accessHeaders()).toEqual({});
    setAccessState({ accessCode: ' kazgasa ', deviceId: 'dev-0123456789abcdef' });
    await apiFetchWith({ fetchFn, ...clock }, 'https://srv.onrender.com/api/chat', { headers: { 'Content-Type': 'application/json' } });
    expect(sent).toEqual({ 'X-Access-Code': 'kazgasa', 'X-Device-Id': 'dev-0123456789abcdef', 'Content-Type': 'application/json' });
    await apiFetchWith({ fetchFn, ...clock }, 'https://srv.onrender.com/api/access-check', { headers: { 'X-Access-Code': 'new' } });
    expect(sent['X-Access-Code']).toBe('new');
  });

  it('«Проверить код»: подходит — ok; не подходит — сообщение сервера', async () => {
    const ok = await checkAccessCode('https://srv.onrender.com', 'c', (async () => json(200, { ok: true, required: true })) as unknown as typeof fetch);
    expect(ok).toEqual({ ok: true, required: true });
    const bad = await checkAccessCode(
      'https://srv.onrender.com',
      'x',
      (async () => json(401, { error: { code: 'ACCESS_CODE', message: 'Код не подходит.' } })) as unknown as typeof fetch,
    );
    expect(bad).toEqual({ ok: false, message: 'Код не подходит.' });
  });
});

describe('адрес сервера', () => {
  it('веб-версия: адрес из EXPO_PUBLIC_API_URL (только https и только в браузере); в Expo Go — автоадрес', () => {
    expect(webServerUrl('web', 'https://structcheck-ai-server.onrender.com/')).toBe('https://structcheck-ai-server.onrender.com');
    expect(webServerUrl('web', 'http://1.2.3.4:8787')).toBeNull();
    // http://localhost — только при разработке (npx expo start --web); в сборке для сайта — нет.
    expect(webServerUrl('web', 'http://localhost:8787', true)).toBe('http://localhost:8787');
    expect(webServerUrl('web', 'http://localhost:8787', false)).toBeNull();
    expect(webServerUrl('web', 'http://192.168.1.5:8787', true)).toBeNull();
    expect(webServerUrl('ios', 'https://structcheck-ai-server.onrender.com')).toBeNull();
    expect(webServerUrl('web', undefined)).toBeNull();
    const web = resolveServerAddress('auto', '', undefined, 'https://srv.onrender.com');
    expect(web).toEqual({ ok: true, url: 'https://srv.onrender.com', source: 'web' });
    expect(resolveServerAddress('auto', '', '172.20.10.2:8081', null)).toEqual({ ok: true, url: 'http://172.20.10.2:8787', source: 'auto' });
  });

  it('установленное приложение (APK): адрес сервера из сборки, только https; в Expo Go — по-прежнему автоадрес', () => {
    const render = 'https://structcheck-ai-server.onrender.com';
    // APK на Android: адрес из eas.json → Render.
    expect(webServerUrl('android', render, false, true)).toBe(render);
    expect(webServerUrl('android', render + '/', false, true)).toBe(render);
    // Expo Go (installedApp = false) — null, остаётся автоадрес ноутбука.
    expect(webServerUrl('android', render, false, false)).toBeNull();
    expect(webServerUrl('ios', render, true)).toBeNull();
    // В APK без https нельзя (даже localhost и даже при разработке); без адреса в сборке — null.
    expect(webServerUrl('android', 'http://172.20.10.2:8787', false, true)).toBeNull();
    expect(webServerUrl('android', 'http://localhost:8787', true, true)).toBeNull();
    expect(webServerUrl('android', undefined, false, true)).toBeNull();
    expect(webServerUrl('android', 'не адрес', false, true)).toBeNull();
    // Итог для «Авто» в APK: адрес Render, хотя hostUri нет (приложение не из Expo).
    expect(resolveServerAddress('auto', '', undefined, webServerUrl('android', render, false, true))).toEqual({
      ok: true,
      url: render,
      source: 'web',
    });
    // «Вручную» в APK по-прежнему главнее «Авто».
    expect(resolveServerAddress('manual', 'http://172.20.10.2:8787', undefined, render)).toEqual({
      ok: true,
      url: 'http://172.20.10.2:8787',
      source: 'manual',
    });
  });

  it('https без порта — без «:8787»; http без порта — 8787, как раньше', () => {
    expect(normalizeServerUrl('https://srv.onrender.com')).toEqual({ ok: true, url: 'https://srv.onrender.com' });
    expect(normalizeServerUrl('192.168.1.34')).toEqual({ ok: true, url: 'http://192.168.1.34:8787' });
  });
});
