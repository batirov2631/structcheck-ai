// «Расчёт лестницы»: примеры посчитаны вручную.
import { describe, expect, it } from 'vitest';
import { blondelText, calcStairs, slopeRatioText } from './stairs';

function ok(floorHeight: number, riserMin = 150, riserMax = 170) {
  const r = calcStairs({ floorHeight, riserMin, riserMax });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.result;
}

describe('расчёт лестницы', () => {
  it('пример автора: этаж 3000 мм → 18 подъёмов по 166,7 мм, b ≈ 296,7 мм, уклон ≈ 29,3°', () => {
    // n = ⌈3000 / 170⌉ = ⌈17,65⌉ = 18; h = 3000 / 18 = 166,667; b = 630 − 333,333 = 296,667
    // L = 17 · 296,667 = 5043,33; α = arctan(166,667 / 296,667) = 29,33°; m = 296,667 / 166,667 = 1,78
    const r = ok(3000);
    expect(r.risers).toBe(18);
    expect(r.h).toBeCloseTo(166.667, 3);
    expect(r.b).toBeCloseTo(296.667, 3);
    expect(r.blondel).toBeCloseTo(630, 9);
    expect(r.blondelOk).toBe(true);
    expect(r.treads).toBe(17);
    expect(r.projection).toBeCloseTo(5043.333, 3);
    expect(r.slopeDeg).toBeCloseTo(29.33, 2);
    expect(r.slopeRatio).toBeCloseTo(1.78, 2);
    expect(r.riserInRange).toBe(true);
    expect(blondelText(r)).toBe('2h + b = 630 мм — в допуске 600–640');
    expect(slopeRatioText(r.slopeRatio)).toBe('1 : 1,78');
  });

  it('деление нацело: 3400 / 170 = 20 подъёмов по 170 мм (не 21)', () => {
    const r = ok(3400);
    expect(r.risers).toBe(20);
    expect(r.h).toBe(170);
    expect(r.b).toBe(290);
  });

  it('этаж 3300 мм: n = ⌈19,41⌉ = 20, h = 165, b = 300, уклон arctan(0,55) = 28,81°', () => {
    const r = ok(3300);
    expect(r.risers).toBe(20);
    expect(r.h).toBe(165);
    expect(r.b).toBe(300);
    expect(r.projection).toBe(19 * 300);
    expect(r.slopeDeg).toBeCloseTo(28.81, 2);
  });

  it('низкий перепад: h ниже желаемого диапазона — помечается', () => {
    const r = ok(200); // n = ⌈1,18⌉ = 2, h = 100 < 150
    expect(r.risers).toBe(2);
    expect(r.h).toBe(100);
    expect(r.riserInRange).toBe(false);
  });

  it('свой диапазон высоты ступени', () => {
    const r = ok(3000, 140, 160); // n = ⌈18,75⌉ = 19, h = 157,89
    expect(r.risers).toBe(19);
    expect(r.h).toBeCloseTo(157.895, 3);
  });

  it('вне допуска — текст «вне допуска»', () => {
    expect(blondelText({ blondel: 650, blondelOk: false })).toBe('2h + b = 650 мм — вне допуска 600–640');
  });

  it('ход расчёта: 7 шагов, итоги совпадают с результатом', () => {
    const r = ok(3000);
    expect(r.steps).toHaveLength(7);
    expect(r.steps[0].value).toBe(18);
    expect(r.steps[1].value).toBe(r.h);
    expect(r.steps[2].value).toBe(r.b);
    expect(r.steps[5].value).toBe(r.slopeDeg);
  });

  it('ошибки ввода', () => {
    expect(calcStairs({ floorHeight: 0, riserMin: 150, riserMax: 170 })).toMatchObject({ ok: false, errors: { floorHeight: expect.any(String) } });
    expect(calcStairs({ floorHeight: NaN, riserMin: 150, riserMax: 170 }).ok).toBe(false);
    expect(calcStairs({ floorHeight: 3000, riserMin: 170, riserMax: 150 })).toMatchObject({ ok: false, errors: { riserMax: 'Не меньше, чем «от»' } });
    expect(calcStairs({ floorHeight: 3000, riserMin: 150, riserMax: 320 })).toMatchObject({ ok: false, errors: { riserMax: expect.any(String) } });
  });
});
