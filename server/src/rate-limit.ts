/**
 * Ограничение частоты вопросов, чтобы не упереться в бесплатный лимит Gemini.
 * Окно «минута» скользящее; «день» — календарные сутки по часам ноутбука.
 * Сервер локальный и пользователь один, поэтому счётчик общий.
 */

export type RateCheck =
  | { ok: true }
  | { ok: false; reason: 'minute' | 'day'; retryAfterSec: number };

export interface RateLimiter {
  /** Проверить и, если можно, засчитать запрос. */
  take: (nowMs?: number) => RateCheck;
}

function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function msUntilMidnight(ms: number): number {
  const d = new Date(ms);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return next.getTime() - ms;
}

export function createRateLimiter(perMinute: number, perDay: number): RateLimiter {
  let recent: number[] = [];
  let day = '';
  let dayCount = 0;

  return {
    take(nowMs = Date.now()) {
      if (dayKey(nowMs) !== day) {
        day = dayKey(nowMs);
        dayCount = 0;
      }
      if (dayCount >= perDay) {
        return { ok: false, reason: 'day', retryAfterSec: Math.ceil(msUntilMidnight(nowMs) / 1000) };
      }

      recent = recent.filter((t) => nowMs - t < 60_000);
      if (recent.length >= perMinute) {
        const oldest = recent[0];
        return { ok: false, reason: 'minute', retryAfterSec: Math.max(1, Math.ceil((oldest + 60_000 - nowMs) / 1000)) };
      }

      recent.push(nowMs);
      dayCount += 1;
      return { ok: true };
    },
  };
}
