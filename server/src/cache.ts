/**
 * Кэш ответов: одинаковый вопрос (с той же ролью и группой, без истории) в течение
 * часа не отправляется в Gemini повторно — экономим бесплатный лимит.
 * Хранится только в памяти сервера, пропадает при перезапуске.
 */

export interface AnswerCache {
  get: (key: string, nowMs?: number) => string | undefined;
  set: (key: string, value: string, nowMs?: number) => void;
}

export function createCache(ttlMs = 60 * 60 * 1000, maxEntries = 200): AnswerCache {
  const map = new Map<string, { value: string; expires: number }>();
  return {
    get(key, nowMs = Date.now()) {
      const hit = map.get(key);
      if (!hit) return undefined;
      if (hit.expires <= nowMs) {
        map.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value, nowMs = Date.now()) {
      map.delete(key);
      map.set(key, { value, expires: nowMs + ttlMs });
      // Самые старые записи удаляются первыми.
      while (map.size > maxEntries) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
      }
    },
  };
}

/** Ключ кэша: регистр и лишние пробелы в вопросе не важны. */
export function cacheKey(role: string, group: string, question: string): string {
  return [role, group, question.toLowerCase().replace(/\s+/g, ' ').trim()].join('|');
}
