import { describe, expect, it } from 'vitest';

import { aiWaitText, SLOW_AFTER_MS, VERY_SLOW_AFTER_MS } from './wait-text';

const base = 'ИИ ищет пункты норм…';

describe('подпись ожидания ответа ИИ', () => {
  it('первые секунды — «ИИ ищет пункты норм… N с»', () => {
    expect(aiWaitText({ elapsedMs: 0, remote: true, waking: false, base })).toBe('ИИ ищет пункты норм… 0 с');
    expect(aiWaitText({ elapsedMs: 7_900, remote: true, waking: false, base })).toBe('ИИ ищет пункты норм… 7 с');
  });

  it('сервер в интернете, долго — «Сервер просыпается, до 1 минуты» с секундами', () => {
    expect(aiWaitText({ elapsedMs: 12_400, remote: true, waking: false, base })).toBe('Сервер просыпается, до 1 минуты… 12 с');
    expect(aiWaitText({ elapsedMs: SLOW_AFTER_MS, remote: true, waking: false, base })).toContain('Сервер просыпается');
  });

  it('сервер на ноутбуке не засыпает — про пробуждение не пишем', () => {
    const t = aiWaitText({ elapsedMs: 12_000, remote: false, waking: false, base });
    expect(t).not.toContain('просыпается');
    expect(t).toBe('ИИ ищет пункты норм… 12 с · Gemini отвечает дольше обычного');
  });

  it('сервер точно спит (повторяем запрос) — сразу про пробуждение', () => {
    expect(aiWaitText({ elapsedMs: 3_000, remote: true, waking: true, base })).toBe('Сервер просыпается, до 1 минуты… 3 с');
  });

  it('очень долго — «всё ещё жду», про запасную модель', () => {
    const t = aiWaitText({ elapsedMs: VERY_SLOW_AFTER_MS, remote: true, waking: false, base });
    expect(t).toMatch(/^Всё ещё жду ответ… 45 с/);
    expect(t).toContain('запасную модель');
  });
});
