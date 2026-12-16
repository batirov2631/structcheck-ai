import { describe, expect, it } from 'vitest';
import { isSchoolId } from '../profile/schools';
import { areaCircle } from './area-circle';
import { beam } from './beam';
import { concreteColumns } from './concrete-columns';
import { formatNumber, initialInputs, parseNumber, runCalculator } from './engine';
import { calcCountLabel, CALCULATORS, catalogFor, findCalculator, searchCalculators, topicTiles } from './registry';
import { slope } from './slope';
import { TOPICS } from './types';
import { unitsForce } from './units-force';
import { unitsPressure } from './units-pressure';

/** Совпадение с точностью до 0,001 % (примеры в файлах округлены до 4–6 знаков). */
function expectClose(actual: number, expected: number) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1e-5 * Math.max(1, Math.abs(expected)));
}

describe('пример из каждого калькулятора считается правильно', () => {
  it.each(CALCULATORS.map((e) => [e.calc.title, e.calc] as const))('%s', (_title, calc) => {
    const r = runCalculator(calc, calc.example.input);
    expect(r.fieldErrors).toEqual({});
    expect(r.error).toBeNull();
    for (const [key, value] of Object.entries(calc.example.expected)) {
      expectClose(r.values![key], value);
    }
    // В примере указаны все результаты калькулятора.
    expect(Object.keys(calc.example.expected).sort()).toEqual(calc.outputs.map((o) => o.key).sort());
  });
});

describe('дополнительные примеры на калькуляторе', () => {
  it('сила: 1 кН = 101,972 кгс = 0,10197 тс', () => {
    // 1000 Н / 9,80665 = 101,9716 кгс
    const r = runCalculator(unitsForce, { value: '1', from: 'kN' });
    expectClose(r.values!.kgf, 101.97162);
    expectClose(r.values!.tf, 0.10197162);
  });

  it('давление: 1 кгс/см² = 0,0980665 МПа = 98,0665 кПа', () => {
    const r = runCalculator(unitsPressure, { value: '1', from: 'kgfcm2' });
    expectClose(r.values!.MPa, 0.0980665);
    expectClose(r.values!.kPa, 98.0665);
  });

  it('уклон: 45° = 100 %; 20 ‰ = 2 % = 1,1458°', () => {
    expectClose(runCalculator(slope, { value: '45', from: 'degrees' }).values!.percent, 100);
    const r = runCalculator(slope, { value: '20', from: 'permille' });
    expectClose(r.values!.percent, 2);
    expectClose(r.values!.degrees, 1.14576); // arctg 0,02 = 1,14576°
  });

  it('уклон: 90° и больше — понятная ошибка', () => {
    expect(runCalculator(slope, { value: '90', from: 'degrees' }).error).toBe('Угол должен быть меньше 90°');
  });

  it('круг: d = 1 м → S = π/4 = 0,7854 м²', () => {
    expectClose(runCalculator(areaCircle, { d: '1' }).values!.S, 0.785398);
  });

  it('балка: второй пример q = 12, L = 5, E = 210 000, I = 5000 → M = 37,5, f = 9,3006 мм', () => {
    const r = runCalculator(beam, { q: '12', L: '5', E: '210000', I: '5000' });
    expectClose(r.values!.M, 37.5);
    expectClose(r.values!.f, 9.300595);
  });
});

describe('проверка ввода', () => {
  it('пустые поля — «Введите значение»; при открытии балки поля пустые (E не подставлен)', () => {
    const r = runCalculator(beam, initialInputs(beam));
    expect(r.values).toBeNull();
    expect(r.fieldErrors.E).toBe('Введите значение');
  });

  it('не число, ноль и отрицательное там, где нельзя', () => {
    const r = runCalculator(beam, { q: '-1', L: '0', E: 'abc', I: '10' });
    expect(r.fieldErrors).toEqual({
      q: 'Не может быть отрицательным',
      L: 'Должно быть больше 0',
      E: 'Введите число, например 2,5',
    });
  });

  it('количество — только целое', () => {
    const r = runCalculator(concreteColumns, { a: '1', b: '1', h: '1', n: '2,5' });
    expect(r.fieldErrors.n).toBe('Нужно целое число');
  });

  it('в переводчике единиц можно отрицательное значение', () => {
    expectClose(runCalculator(unitsForce, { value: '-5', from: 'tf' }).values!.kN, -49.03325);
  });

  it('число с запятой, пробелами и точкой', () => {
    expect(parseNumber('2,5')).toBe(2.5);
    expect(parseNumber('2.5')).toBe(2.5);
    expect(parseNumber(' 1 000,5 ')).toBe(1000.5);
    expect(parseNumber('-0,2')).toBe(-0.2);
    expect(parseNumber('')).toBeNaN();
    expect(parseNumber('1,2,3')).toBeNaN();
    expect(parseNumber('10 кН')).toBeNaN();
  });
});

describe('формат результата', () => {
  it('запятая, лишние нули убраны, пробел между тысячами', () => {
    expect(formatNumber(8.4375, 4)).toBe('8,4375');
    expect(formatNumber(45, 3)).toBe('45');
    expect(formatNumber(49.03325, 3)).toBe('49,033');
    expect(formatNumber(49033.25, 2)).toBe('49 033,25');
    expect(formatNumber(1500, 2)).toBe('1500');
    expect(formatNumber(-2.5, 2)).toBe('-2,5');
    expect(formatNumber(0, 3)).toBe('0');
  });

  it('очень маленькие числа — в виде степени', () => {
    expect(formatNumber(0.000012, 3)).toBe('1,2·10⁻⁵');
  });
});

describe('список калькуляторов', () => {
  it('коды калькуляторов уникальные и латиницей', () => {
    const ids = CALCULATORS.map((e) => e.calc.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('темы существуют, школы существуют в schools.ts', () => {
    const topics = TOPICS.map((t) => t.id);
    for (const e of CALCULATORS) {
      expect(topics).toContain(e.calc.topic);
      if (e.schools !== 'all') for (const s of e.schools) expect(isSchoolId(s)).toBe(true);
    }
  });

  it('ключи полей и результатов внутри калькулятора не повторяются', () => {
    for (const { calc } of CALCULATORS) {
      const fields = calc.fields.map((f) => f.key);
      const outs = calc.outputs.map((o) => o.key);
      expect(new Set(fields).size).toBe(fields.length);
      expect(new Set(outs).size).toBe(outs.length);
    }
  });

  it('каталог: сейчас все калькуляторы общие, блок «Для вашей школы» пуст; балку видят все', () => {
    for (const school of ['construction', 'engineering', 'arch-design', 'other']) {
      const c = catalogFor(school);
      expect(c.forSchool).toEqual([]);
      expect(c.general.flatMap((g) => g.calcs.map((x) => x.id))).toContain('beam-udl');
    }
  });

  it('каталог: темы в порядке Сопромат → Единицы → Площади и объёмы → Уклоны', () => {
    expect(catalogFor('construction').general.map((g) => g.topic.name)).toEqual([
      'Сопромат',
      'Единицы измерения',
      'Площади и объёмы',
      'Уклоны',
    ]);
  });

  it('поиск калькулятора по коду', () => {
    expect(findCalculator('slope')?.title).toBe('Уклон: % ↔ градусы ↔ промилле');
    expect(findCalculator('nope')).toBeUndefined();
  });
});

describe('каталог плитками и поиск', () => {
  it('одна плитка на тему, в порядке тем; все калькуляторы на месте', () => {
    const tiles = topicTiles('construction');
    expect(tiles.map((t) => t.topic.id)).toEqual(['mechanics', 'units', 'geometry', 'slopes']);
    expect(tiles.reduce((n, t) => n + t.calcs.length, 0)).toBe(CALCULATORS.length);
  });

  it('поиск по названию, описанию и теме; ё = е; пустой запрос — пусто', () => {
    expect(searchCalculators('construction', 'балка').map((c) => c.id)).toContain(beam.id);
    expect(searchCalculators('construction', 'ПРОГИБ').map((c) => c.id)).toContain(beam.id);
    expect(searchCalculators('construction', 'бетон').length).toBeGreaterThanOrEqual(3);
    expect(searchCalculators('construction', 'уклон').map((c) => c.id)).toEqual([slope.id]);
    expect(searchCalculators('construction', '  ')).toEqual([]);
    expect(searchCalculators('construction', 'небывальщина')).toEqual([]);
  });

  it('склонение: расчёт, расчёта, расчётов', () => {
    expect([1, 2, 5, 11, 21, 22, 13].map(calcCountLabel)).toEqual([
      '1 расчёт',
      '2 расчёта',
      '5 расчётов',
      '11 расчётов',
      '21 расчёт',
      '22 расчёта',
      '13 расчётов',
    ]);
  });
});
