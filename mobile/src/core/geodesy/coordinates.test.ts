// «Координаты»: проверка на примерах, посчитанных вручную.
import { describe, expect, it } from 'vitest';
import { parseNumber } from '../../calculators/engine';
import {
  analyzePoints,
  COORDINATE_EXAMPLES,
  crossingSides,
  direct,
  DIRECT_EXAMPLE,
  directSteps,
  formatDms,
  gaussArea,
  inverse,
  inverseSteps,
  parseAngle,
  parsePointRows,
  toDms,
  toHectares,
} from './coordinates';

const rect = COORDINATE_EXAMPLES[0].points;
const plot = COORDINATE_EXAMPLES[1].points;

describe('обратная геодезическая задача', () => {
  it('дирекционный угол во всех четвертях (X — север, Y — восток)', () => {
    const o = { x: 0, y: 0 };
    expect(inverse(o, { x: 10, y: 0 }).alpha).toBe(0); // на север
    expect(inverse(o, { x: 0, y: 10 }).alpha).toBeCloseTo(90, 10); // на восток
    expect(inverse(o, { x: -10, y: 0 }).alpha).toBeCloseTo(180, 10);
    expect(inverse(o, { x: 0, y: -10 }).alpha).toBeCloseTo(270, 10);
    expect(inverse(o, { x: 10, y: 10 }).alpha).toBeCloseTo(45, 10);
    expect(inverse(o, { x: -10, y: 10 }).alpha).toBeCloseTo(135, 10);
    expect(inverse(o, { x: -10, y: -10 }).alpha).toBeCloseTo(225, 10);
    expect(inverse(o, { x: 10, y: -10 }).alpha).toBeCloseTo(315, 10);
  });

  it('совпадающие точки: длина 0, угол не определён', () => {
    expect(inverse({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ dx: 0, dy: 0, length: 0, alpha: null });
  });

  it('неправильный участок: стороны и углы (вручную)', () => {
    const { sides } = analyzePoints(plot);
    // 1–2: ΔX = 80, ΔY = 60 → d = 100, α = arctan(60/80) = 36,8699° = 36°52′12″
    expect(sides[0].length).toBeCloseTo(100, 9);
    expect(formatDms(sides[0].alpha!)).toBe('36°52′12″');
    // 2–3: ΔX = −30, ΔY = 90 → d = √9000 = 94,868; α = 180 − 71,5651 = 108,4349° = 108°26′06″
    expect(sides[1].length).toBeCloseTo(94.868, 3);
    expect(formatDms(sides[1].alpha!)).toBe('108°26′06″');
    // 3–4: ΔX = −90, ΔY = −20 → d = √8500 = 92,195; α = 180 + 12,5288 = 192,5288°
    expect(sides[2].length).toBeCloseTo(92.195, 3);
    expect(sides[2].alpha!).toBeCloseTo(192.5288, 4);
    // 4–5: ΔX = −20, ΔY = −80 → d = √6800 = 82,462; α = 180 + 75,9638 = 255,9638°
    expect(sides[3].length).toBeCloseTo(82.462, 3);
    expect(sides[3].alpha!).toBeCloseTo(255.9638, 4);
    // 5–1 (замыкающая): ΔX = 60, ΔY = −50 → d = √6100 = 78,102; α = 360 − 39,8056 = 320,1944°
    expect(sides[4]).toMatchObject({ from: 5, to: 1 });
    expect(sides[4].length).toBeCloseTo(78.102, 3);
    expect(sides[4].alpha!).toBeCloseTo(320.1944, 4);
  });

  it('две точки — одна сторона, без площади', () => {
    const r = analyzePoints([{ x: 0, y: 0 }, { x: 3, y: 4 }]);
    expect(r.sides).toHaveLength(1);
    expect(r.sides[0].length).toBe(5);
    expect(r.area).toBeNull();
    expect(r.perimeter).toBeNull();
  });
});

describe('площадь по формуле Гаусса и периметр', () => {
  it('прямоугольник 100 × 50 м: 5000 м² = 0,5 га, периметр 300 м', () => {
    const r = analyzePoints(rect);
    expect(r.area).toBe(5000);
    expect(toHectares(r.area!)).toBe(0.5);
    expect(r.perimeter).toBe(300);
    expect(r.sides.map((s) => s.alpha)).toEqual([90, 0, 270, 180]);
    expect(r.crossings).toEqual([]);
  });

  it('неправильный участок: 2S = 1000 + 27000 + 10500 − 6000 − 5200 = 27300 → 13 650 м²', () => {
    const r = analyzePoints(plot);
    expect(r.area).toBe(13650);
    expect(toHectares(r.area!)).toBeCloseTo(1.365, 10);
    expect(r.perimeter!).toBeCloseTo(100 + 94.868 + 92.195 + 82.462 + 78.102, 2);
    expect(r.crossings).toEqual([]);
  });

  it('обход в другую сторону — та же площадь', () => {
    expect(gaussArea([...plot].reverse())).toBe(13650);
  });

  it('треугольник 3-4-5: площадь 6', () => {
    expect(gaussArea([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 0, y: 4 }])).toBe(6);
  });
});

describe('пересечение сторон', () => {
  it('«бантик» (стороны 1–2 и 3–4 пересекаются) — предупреждение', () => {
    const bow = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
    expect(crossingSides(bow)).toEqual([[1, 3]]);
    expect(analyzePoints(bow).crossings).toEqual([[1, 3]]);
  });

  it('у правильных контуров пересечений нет; соседние стороны не считаются', () => {
    expect(crossingSides(rect)).toEqual([]);
    expect(crossingSides(plot)).toEqual([]);
    expect(crossingSides([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }])).toEqual([]);
  });
});

describe('прямая геодезическая задача', () => {
  it('из точки 1 участка: d = 100 м, α = 36°52′12″ → точка 2 (180; 260)', () => {
    const p = direct({ x: 100, y: 200 }, 100, parseAngle(DIRECT_EXAMPLE.alpha));
    expect(p.x).toBeCloseTo(180, 3);
    expect(p.y).toBeCloseTo(260, 3);
  });

  it('по осям: α = 90° → только Y растёт', () => {
    const p = direct({ x: 10, y: 20 }, 50, 90);
    expect(p.x).toBeCloseTo(10, 10);
    expect(p.y).toBeCloseTo(70, 10);
  });

  it('обратная задача после прямой даёт ту же длину и угол', () => {
    const a = { x: 1234.56, y: 789.01 };
    const b = direct(a, 256.78, 211.5);
    const back = inverse(a, b);
    expect(back.length).toBeCloseTo(256.78, 9);
    expect(back.alpha!).toBeCloseTo(211.5, 9);
  });

  it('ход расчёта: 4 шага, итог — координаты второй точки', () => {
    const a = { x: 100, y: 200 };
    const b = direct(a, 100, 36.87);
    const steps = directSteps(a, 100, 36.87, b);
    expect(steps.map((s) => s.title)).toEqual(['Приращение ΔX', 'Приращение ΔY', 'Координата X₂', 'Координата Y₂']);
    expect(steps[2].value).toBe(b.x);
  });
});

describe('градусы, минуты, секунды', () => {
  it('перевод и перенос 60″ → 1′', () => {
    expect(toDms(36.8698976)).toEqual({ deg: 36, min: 52, sec: 12 });
    expect(toDms(29.9999999)).toEqual({ deg: 30, min: 0, sec: 0 });
    expect(toDms(359.99999999)).toEqual({ deg: 0, min: 0, sec: 0 });
    expect(formatDms(5.5)).toBe('5°30′00″');
  });

  it('разбор угла: десятичные и °′″ в разных записях', () => {
    expect(parseAngle('36,5')).toBe(36.5);
    expect(parseAngle('36°52′12″')).toBeCloseTo(36.87, 10);
    expect(parseAngle('36 52 12')).toBeCloseTo(36.87, 10);
    expect(parseAngle(`36°52'12"`)).toBeCloseTo(36.87, 10);
    expect(parseAngle('36-52')).toBeCloseTo(36 + 52 / 60, 10);
    expect(parseAngle('36°60′')).toBeNaN();
    expect(parseAngle('abc')).toBeNaN();
    expect(parseAngle('')).toBeNaN();
  });
});

describe('ввод таблицы точек и ход расчёта', () => {
  it('ошибки по полям, минимум две точки', () => {
    const bad = parsePointRows([{ x: '1', y: '' }, { x: 'abc', y: '2,5' }], parseNumber);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(['1.y', '2.x']);
    const one = parsePointRows([{ x: '1', y: '2' }], parseNumber);
    expect(one).toMatchObject({ ok: false, message: 'Нужно не меньше двух точек' });
    expect(parsePointRows([{ x: '1 000,5', y: '0' }, { x: '0', y: '0' }], parseNumber)).toEqual({
      ok: true,
      points: [{ x: 1000.5, y: 0 }, { x: 0, y: 0 }],
    });
  });

  it('ход расчёта прямоугольника: по 2 шага на сторону и 4 шага площади', () => {
    const steps = inverseSteps(rect, analyzePoints(rect));
    expect(steps).toHaveLength(4 * 2 + 4);
    expect(steps.at(-3)).toMatchObject({ title: 'Площадь', value: 5000 });
    expect(steps.at(-2)).toMatchObject({ title: 'Площадь в гектарах', value: 0.5 });
    expect(steps.at(-1)).toMatchObject({ title: 'Периметр', value: 300 });
  });
});
