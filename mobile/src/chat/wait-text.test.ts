import { describe, expect, it } from 'vitest';

import { aiWaitText, SLOW_AFTER_MS, VERY_SLOW_AFTER_MS } from './wait-text';

const base = 'ИИ думает…';

describe('подпись ожидания ответа ИИ', () => {
  it('первые секунды — просто «ИИ думает…»', () => {
    expect(aiWaitText({ elapsedMs: 0, remote: true, waking: false, base })).toBe(base);
    expect(aiWaitText({ elapsedMs: SLOW_AFTER_MS - 1, remote: true, waking: false, base })).toBe(base);
  });

  it('сервер в интернете, долго — «сервер просыпается, до 1 минуты»', () => {
    const t = aiWaitText({ elapsedMs: SLOW_AFTER_MS, remote: true, waking: false, base });
    expect(t).toContain('ИИ думает…');
    expect(t).toContain('сервер просыпается, до 1 минуты');
  });

  it('сервер на ноутбуке не засыпает — про пробуждение не пишем', () => {
    const t = aiWaitText({ elapsedMs: SLOW_AFTER_MS, remote: false, waking: false, base });
    expect(t).not.toContain('просыпается');
    expect(t).toContain('дольше обычного');
  });

  it('сервер точно спит (повторяем запрос) — сразу про пробуждение', () => {
    expect(aiWaitText({ elapsedMs: 0, remote: true, waking: true, base })).toBe('Сервер ИИ просыпается, до 1 минуты…');
  });

  it('очень долго — «всё ещё жду», про запасную модель', () => {
    const t = aiWaitText({ elapsedMs: VERY_SLOW_AFTER_MS, remote: true, waking: false, base });
    expect(t).toMatch(/^Всё ещё жду ответ/);
    expect(t).toContain('запасную модель');
  });
});
