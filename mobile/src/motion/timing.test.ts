import { describe, expect, it } from 'vitest';

import {
  barWidth,
  countUpValue,
  dayEnterOffset,
  easeOutCubic,
  FILL_MS,
  staggerDelay,
  verdictHaptic,
} from './timing';

describe('анимации: замедление и досчёт', () => {
  it('замедление от 0 до 1, быстрее в начале', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
  });

  it('число досчитывается от 0 до значения и в конце ровно равно ему', () => {
    expect(countUpValue(87, 0)).toBe(0);
    const mid = countUpValue(87, FILL_MS / 2);
    expect(mid).toBeGreaterThan(43);
    expect(mid).toBeLessThan(87);
    expect(countUpValue(87, FILL_MS)).toBe(87);
    expect(countUpValue(87, FILL_MS * 3)).toBe(87);
    expect(countUpValue(100, FILL_MS - 1)).toBeLessThanOrEqual(100);
  });

  it('без анимации (длительность 0) — сразу конечное значение', () => {
    expect(countUpValue(42, 0, 0)).toBe(42);
  });

  it('числа растут монотонно', () => {
    let prev = -1;
    for (let t = 0; t <= FILL_MS; t += 16) {
      const v = countUpValue(250, t);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});

describe('анимации: лесенка, свайп, вибрация, полоса', () => {
  it('задержка лесенкой 40 мс и не дальше 10-го', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(3)).toBe(120);
    expect(staggerDelay(10)).toBe(400);
    expect(staggerDelay(50)).toBe(400);
    expect(staggerDelay(-2)).toBe(0);
  });

  it('новый день приезжает со стороны свайпа', () => {
    expect(dayEnterOffset(1, 2)).toBeGreaterThan(0);
    expect(dayEnterOffset(3, 0)).toBeLessThan(0);
    expect(dayEnterOffset(2, 2)).toBe(0);
    expect(dayEnterOffset(null, 4)).toBe(0);
  });

  it('вибрация: проходит — успех, не проходит — предупреждение', () => {
    expect(verdictHaptic('ok')).toBe('success');
    expect(verdictHaptic('fail')).toBe('warning');
    expect(verdictHaptic('unsupported')).toBeNull();
  });

  it('полоса не шире 100 % и не меньше 0', () => {
    expect(barWidth(180)).toBe(100);
    expect(barWidth(37)).toBe(37);
    expect(barWidth(null)).toBe(0);
    expect(barWidth(-5)).toBe(0);
  });
});
