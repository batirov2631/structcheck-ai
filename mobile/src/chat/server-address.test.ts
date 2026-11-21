import { describe, expect, it } from 'vitest';
import { NOT_DEV_MESSAGE, resolveServerAddress, serverUrlFromHostUri, TUNNEL_MESSAGE } from './server-address';

describe('автоадрес из адреса Expo', () => {
  it.each([
    ['172.20.10.2:8081', 'http://172.20.10.2:8787'], // раздача с iPhone
    ['192.168.1.34:8081', 'http://192.168.1.34:8787'], // домашний Wi-Fi
    ['exp://10.0.0.5:8081', 'http://10.0.0.5:8787'],
    ['localhost:8081', 'http://localhost:8787'], // симулятор
  ])('%s → %s', (hostUri, url) => {
    expect(serverUrlFromHostUri(hostUri)).toEqual({ ok: true, url, source: 'auto' });
  });

  it.each(['abcd-anonymous-8081.exp.direct', 'abcd-anonymous-8081.exp.direct:80', 'x1y2.ngrok.io'])(
    'туннель (%s) → подсказка про --tunnel',
    (hostUri) => {
      expect(serverUrlFromHostUri(hostUri)).toEqual({ ok: false, reason: 'tunnel', message: TUNNEL_MESSAGE });
    },
  );

  it('не режим разработки (нет hostUri) → подсказка выбрать «Вручную»', () => {
    expect(serverUrlFromHostUri(undefined)).toEqual({ ok: false, reason: 'not-dev', message: NOT_DEV_MESSAGE });
    expect(serverUrlFromHostUri('')).toMatchObject({ reason: 'not-dev' });
  });

  it('неправильный IP (999) не принимается за адрес', () => {
    expect(serverUrlFromHostUri('999.1.1.1:8081').ok).toBe(false);
  });
});

describe('итоговый адрес по настройке', () => {
  it('«Авто» — по Expo, ручное поле не мешает', () => {
    expect(resolveServerAddress('auto', 'http://1.2.3.4:8787', '172.20.10.2:8081')).toEqual({
      ok: true,
      url: 'http://172.20.10.2:8787',
      source: 'auto',
    });
  });

  it('«Вручную» — адрес из Профиля, даже при туннеле', () => {
    expect(resolveServerAddress('manual', '192.168.1.34', 'x.exp.direct')).toEqual({
      ok: true,
      url: 'http://192.168.1.34:8787',
      source: 'manual',
    });
  });

  it('«Вручную», но адрес пустой или неправильный', () => {
    expect(resolveServerAddress('manual', '', '172.20.10.2:8081')).toMatchObject({ ok: false, reason: 'no-manual' });
    expect(resolveServerAddress('manual', 'мой ноутбук', null)).toMatchObject({ ok: false, reason: 'bad-manual' });
  });
});
