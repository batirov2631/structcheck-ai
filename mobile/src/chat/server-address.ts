/**
 * Адрес сервера ИИ-чата.
 *  - «Авто» (по умолчанию): IP ноутбука берём из адреса, с которого Expo Go загрузил
 *    приложение (Constants.expoConfig.hostUri, например '172.20.10.2:8081'), порт — 8787.
 *    Сервер ИИ и Expo запущены на одном ноутбуке (npm run dev), поэтому IP совпадает.
 *  - «Вручную»: адрес из Профиля — запасной вариант.
 * Чистые функции — их проверяют тесты.
 */

import { DEFAULT_PORT, normalizeServerUrl } from './client';

export type ServerMode = 'auto' | 'manual';

export type ServerAddress =
  /** source 'web' — адрес сервера в интернете, заданный при сборке веб-версии (EXPO_PUBLIC_API_URL). */
  | { ok: true; url: string; source: ServerMode | 'web' }
  | { ok: false; reason: 'not-dev' | 'tunnel' | 'no-manual' | 'bad-manual'; message: string };

export const NOT_DEV_MESSAGE =
  'Автоадрес работает, только когда приложение открыто через Expo с ноутбука (npm run dev). ' +
  'Выберите «Вручную» и впишите адрес, который напечатал сервер.';

export const TUNNEL_MESSAGE =
  'Приложение запущено через --tunnel (интернет-туннель): так телефон не видит ноутбук напрямую, ' +
  'и автоадрес не работает. Запустите без --tunnel (телефон и ноутбук в одной сети, например ' +
  'раздача с iPhone) или выберите «Вручную» и впишите адрес сервера.';

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** '172.20.10.2:8081' → 'http://172.20.10.2:8787'. Туннель (*.exp.direct, ngrok) — понятная ошибка. */
export function serverUrlFromHostUri(hostUri: string | null | undefined, port = DEFAULT_PORT): ServerAddress {
  const raw = (hostUri ?? '').trim();
  if (raw === '') return { ok: false, reason: 'not-dev', message: NOT_DEV_MESSAGE };

  const host = raw.replace(/^[a-z]+:\/\//i, '').split(/[/:?#]/)[0].toLowerCase();
  if (/(^|\.)exp\.direct$|ngrok/.test(host)) {
    return { ok: false, reason: 'tunnel', message: TUNNEL_MESSAGE };
  }
  const ip = IPV4.exec(host);
  if (ip && ip.slice(1).every((n) => Number(n) <= 255)) {
    return { ok: true, url: `http://${host}:${port}`, source: 'auto' };
  }
  if (host === 'localhost' || /^[a-z0-9-]+(\.local)?$/.test(host)) {
    // localhost — симулятор на этом же компьютере; имя-хост в локальной сети тоже подойдёт.
    return { ok: true, url: `http://${host}:${port}`, source: 'auto' };
  }
  return { ok: false, reason: 'tunnel', message: TUNNEL_MESSAGE };
}

/**
 * Адрес сервера в интернете (EXPO_PUBLIC_API_URL при сборке, например
 * https://structcheck-ai-server.onrender.com) — для веб-версии и для установленного приложения (APK).
 * Только https. В Expo Go (installedApp = false) — null: там автоадрес ноутбука.
 */
export function webServerUrl(
  platform: string,
  envValue: string | undefined,
  isDev = false,
  installedApp = false,
): string | null {
  if (!envValue) return null;
  if (platform !== 'web' && !installedApp) return null;
  const n = normalizeServerUrl(envValue);
  if (!n.ok) return null;
  if (n.url.startsWith('https://')) return n.url;
  if (platform !== 'web') return null;
  // Только при локальной разработке (npx expo start --web): сервер на этом же компьютере по http.
  // В сборке для structcheck.expo.app (__DEV__ = false) — только https.
  return isDev && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(n.url) ? n.url : null;
}

/** Итоговый адрес по настройке: «Авто» (в веб-версии — адрес из сборки) или «Вручную». */
export function resolveServerAddress(
  mode: ServerMode,
  manualUrl: string,
  hostUri: string | null | undefined,
  webUrl: string | null = null,
): ServerAddress {
  if (mode === 'auto' && webUrl) return { ok: true, url: webUrl, source: 'web' };
  if (mode === 'auto') return serverUrlFromHostUri(hostUri);
  if (manualUrl.trim() === '') {
    return { ok: false, reason: 'no-manual', message: 'Впишите адрес сервера в Профиле (или выберите «Авто»).' };
  }
  const n = normalizeServerUrl(manualUrl);
  return n.ok
    ? { ok: true, url: n.url, source: 'manual' }
    : { ok: false, reason: 'bad-manual', message: `Адрес в Профиле: ${n.error}` };
}
