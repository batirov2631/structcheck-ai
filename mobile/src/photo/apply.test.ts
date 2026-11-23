import { describe, expect, it } from 'vitest';
import { beam } from '../calculators/beam';
import { concreteColumns } from '../calculators/concrete-columns';
import { concreteSlab } from '../calculators/concrete-slab';
import { parseNumber, runCalculator } from '../calculators/engine';
import { CALCULATORS } from '../calculators/registry';
import { unitsForce } from '../calculators/units-force';
import { applyExtraction, photoRequestFields, supportsPhoto, toInputString } from './apply';

const hi = (value: number, unit: string | null) => ({ value, unit, confidence: 'high' as const });

describe('какие расчёты заполняются по фото', () => {
  it('балка и площади/объёмы — да; переводчики единиц и уклон — нет', () => {
    const withPhoto = CALCULATORS.filter((e) => supportsPhoto(e.calc)).map((e) => e.calc.id);
    expect(withPhoto).toEqual([
      'beam-udl',
      'area-rectangle',
      'area-circle',
      'area-trapezoid',
      'concrete-slab',
      'concrete-strip',
      'concrete-columns',
    ]);
    expect(supportsPhoto(unitsForce)).toBe(false);
  });

  it('описание полей для сервера: ключ, подпись, единицы', () => {
    expect(photoRequestFields(beam)[1]).toEqual({ key: 'L', label: 'Пролёт L', units: ['м', 'см', 'мм'] });
  });
});

describe('перевод в единицы формы', () => {
  it('эскиз 1: L = 6 м, q = 10 кН/м — как есть; E и I на фото нет — не трогаем', () => {
    const r = applyExtraction(beam, {
      q: hi(10, 'кН/м'),
      L: hi(6, 'м'),
      E: { value: null, unit: null, confidence: 'low' },
      I: { value: null, unit: null, confidence: 'low' },
    });
    expect(r.values).toEqual({ q: '10', L: '6' });
    expect(r.status).toEqual({ q: 'filled', L: 'filled' });
    expect(r.filledCount).toBe(2);
  });

  it('эскиз 2: 6000 мм → 6 м; 1 тс/м → 9,80665 кН/м', () => {
    const r = applyExtraction(beam, { q: hi(1, 'тс/м'), L: hi(6000, 'мм') });
    expect(r.values).toEqual({ q: '9,80665', L: '6' });
  });

  it('эскиз 3 (плита): 200 мм → 0,2 м; объём после «Рассчитать» — 4,8 м³', () => {
    const r = applyExtraction(concreteSlab, { L: hi(6, 'м'), B: hi(4, 'м'), t: hi(200, 'мм') });
    expect(r.values).toEqual({ L: '6', B: '4', t: '0,2' });
    expect(runCalculator(concreteSlab, r.values).values!.V).toBeCloseTo(4.8, 9);
  });

  it('модуль и момент инерции: 2,1 ГПа… → МПа, 8000 мм⁴ → 0,8 см⁴, кгс/см² → МПа', () => {
    const r = applyExtraction(beam, {
      E: hi(210, 'ГПа'),
      I: hi(8000, 'мм⁴'),
    });
    expect(r.values).toEqual({ E: '210000', I: '0,8' });
    expect(applyExtraction(beam, { E: hi(2_100_000, 'кгс/см²') }).values.E).toBe('205939,65');
  });

  it('количество без единицы на фото → «шт» по умолчанию', () => {
    expect(applyExtraction(concreteColumns, { n: hi(12, null) }).values).toEqual({ n: '12' });
  });

  it('низкая уверенность → не заполняем, пометка «не удалось уверенно распознать»', () => {
    const r = applyExtraction(beam, { L: { value: 6, unit: 'м', confidence: 'low' } });
    expect(r.values).toEqual({});
    expect(r.status).toEqual({ L: 'unsure' });
  });

  it('средняя уверенность → заполняем (с пометкой «проверьте»)', () => {
    expect(applyExtraction(beam, { L: { value: 6, unit: 'м', confidence: 'medium' } }).status).toEqual({ L: 'filled' });
  });

  it('непонятная единица (сервер вернул без единицы) → не заполняем', () => {
    const r = applyExtraction(beam, { q: hi(10, null) });
    expect(r.values).toEqual({});
    expect(r.status).toEqual({ q: 'unsure' });
  });

  it('лишние поля (которых нет в форме) игнорируются', () => {
    expect(applyExtraction(beam, { X: hi(1, 'м') }).filledCount).toBe(0);
  });
});

describe('число для поля ввода', () => {
  it('запятая, без «хвостов» плавающей точки, читается обратно', () => {
    expect(toInputString(0.1 + 0.2)).toBe('0,3');
    expect(toInputString(6)).toBe('6');
    expect(toInputString(9.80665)).toBe('9,80665');
    for (const x of [0.3, 6, 9.80665, 0.0008, 205939.65]) expect(parseNumber(toInputString(x))).toBeCloseTo(x, 9);
  });
});
