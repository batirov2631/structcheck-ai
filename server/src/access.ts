/**
 * Публичный режим сервера (Render): кто может обращаться к ИИ.
 *  - CORS: только веб-версия на *.expo.app, localhost и запросы без Origin (Expo Go на телефоне);
 *  - код доступа (ACCESS_CODE): без него ИИ не отвечает; на ноутбуке (кода нет) — как раньше;
 *  - лимит: не больше N запросов к ИИ в час с одного устройства (X-Device-Id) и запасной — с одного IP.
 * Чистые функции — их проверяют тесты.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

/** Веб-версия на EAS Hosting: https://my-app.expo.app и https://my-app--abc123.expo.app. */
const EXPO_APP = /^https:\/\/[a-z0-9-]+\.expo\.app$/;
/** Разработка: веб-версия из npx expo start (localhost:8081 и т. п.). */
const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

/**
 * Можно ли браузеру с этим Origin обращаться к серверу.
 * Нет Origin — это не браузер (Expo Go, curl): CORS к нему не относится.
 */
export function isAllowedOrigin(origin: string | undefined, extra: readonly string[] = []): boolean {
  if (origin === undefined || origin === '') return true;
  return EXPO_APP.test(origin) || LOCALHOST.test(origin) || extra.includes(origin);
}

/** Сравнение кода без утечки по времени (хэши одной длины). */
export function codeMatches(given: string | undefined, expected: string): boolean {
  if (!given) return false;
  const a = createHash('sha256').update(given.trim()).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/** IP клиента: за прокси Render — первый адрес из X-Forwarded-For. */
export function clientIp(req: Pick<IncomingMessage, 'headers' | 'socket'>): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || 'unknown';
}

/** Номер устройства из заголовка; странный или пустой — null. */
export function deviceId(req: Pick<IncomingMessage, 'headers'>): string | null {
  const v = req.headers['x-device-id'];
  const id = Array.isArray(v) ? v[0] : v;
  return typeof id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(id) ? id : null;
}

export type HourlyTake = { ok: true; left: number } | { ok: false; retryAfterSec: number };

/** Не больше limit событий за последний час на ключ (устройство или IP). */
export function createHourlyLimiter(limit: number, now: () => number = Date.now) {
  const HOUR = 60 * 60 * 1000;
  const hits = new Map<string, number[]>();
  return {
    take(key: string): HourlyTake {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((x) => t - x < HOUR);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { ok: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + HOUR - t) / 1000)) };
      }
      recent.push(t);
      hits.set(key, recent);
      // Чтобы память не росла: старые ключи без событий за час выбрасываем.
      if (hits.size > 5000) for (const [k, v] of hits) if (v.every((x) => t - x >= HOUR)) hits.delete(k);
      return { ok: true, left: limit - recent.length };
    },
  };
}
