import { describe, expect, it } from 'vitest';
import { beam } from './beam';
import { num, parseNumber, runCalculator } from './engine';
import { formulaToText, frac } from './formula';
import { CALCULATORS } from './registry';
import { slope } from './slope';
import { unitsForce } from './units-force';

describe('ход расчёта у каждого калькулятора', () => {
  it.each(CALCULATORS.map((e) => [e.calc.title, e.calc] as const))('%s', (_title, calc) => {
    const r = runCalculator(calc, calc.example.input);
    expect(r.steps).not.toBeNull();
    const steps = r.steps!;
    expect(steps.length).toBeGreaterThan(0);

    // Каждый результат — итог своего шага, и числа совпадают с итоговыми.
    for (const out of calc.outputs) {
      const step = steps.find((s) => s.outputKey === out.key);
      expect(step, `нет шага для результата ${out.key}`).toBeDefined();
      expect(step!.value).toBeCloseTo(r.values![out.key], 9);
    }

    // У каждого шага есть название, обе формулы и конечное число.
    for (const s of steps) {
      expect(s.title.trim()).not.toBe('');
      expect(formulaToText(s.formula).trim()).not.toBe('');
      expect(formulaToText(s.substituted).trim()).not.toBe('');
      expect(Number.isFinite(s.value)).toBe(true);
    }

    // Введённые числа видны в подстановках.
    const allSubstituted = steps.map((s) => formulaToText(s.substituted)).join(' ');
    for (const field of calc.fields) {
      if (field.kind !== 'number') continue;
      const typed = parseNumber(calc.example.input[field.key]);
      expect(allSubstituted, `в шагах нет числа ${field.key}`).toContain(num(typed));
    }
  });
});

describe('ход расчёта балки — как в ручном расчёте', () => {
  const r = runCalculator(beam, { q: '10', L: '6', E: '200000', I: '10000' });
  const text = r.steps!.map((s) => `${s.title}: ${formulaToText(s.substituted)} = ${num(s.value)} ${s.unit}`);

  it('R = 10 · 6 / 2 = 30 кН; M = 10 · 6² / 8 = 45 кН·м', () => {
    expect(text[0]).toBe('Реакции опор R_A = R_B: R = (10 · 6) / 2 = 30 кН');
    expect(text[2]).toBe('Изгибающий момент M_max (середина пролёта): M = (10 · 6²) / 8 = 45 кН·м');
  });

  it('E·I = 200 000 · 10 000 · 10⁻⁵ = 20 000 кН·м²; f = 8,4375 мм', () => {
    expect(text[3]).toBe('Жёсткость сечения E·I (МПа · см⁴ → кН·м²): E·I = 200 000 · 10 000 · 10⁻⁵ = 20 000 кН·м²');
    expect(r.steps![4].value).toBeCloseTo(8.4375, 9);
    expect(formulaToText(r.steps![4].substituted)).toBe('f = (5 · 10 · 6⁴) / (384 · 20 000) · 1000');
  });
});

describe('другие примеры шагов', () => {
  it('уклон 10 %: tg α = 10 / 100 = 0,1 → 5,711°', () => {
    const r = runCalculator(slope, { value: '10', from: 'percent' });
    expect(formulaToText(r.steps![0].substituted)).toBe('tg α = 10 / 100');
    expect(r.steps![0].value).toBeCloseTo(0.1, 12);
    expect(formulaToText(r.steps![2].substituted)).toBe('α = arctg 0,1');
  });

  it('сила 5 тс: в Н — 5 · 9806,65 = 49 033,25 Н, в кН — 49 033,25 / 1000', () => {
    const r = runCalculator(unitsForce, { value: '5', from: 'tf' });
    expect(formulaToText(r.steps![0].substituted)).toBe('x₀ = 5 · 9806,65');
    expect(r.steps![0].value).toBeCloseTo(49033.25, 9);
    expect(formulaToText(r.steps!.find((s) => s.outputKey === 'kN')!.substituted)).toBe('x = 49 033,25 / 1000');
  });

  it('нет результата (ошибка в полях) — нет и шагов', () => {
    expect(runCalculator(beam, { q: '', L: '6', E: '1', I: '1' }).steps).toBeNull();
  });
});

describe('формулы текстом', () => {
  it('дробь со скобками там, где нужно', () => {
    expect(formulaToText(['M = ', frac('q · L²', '8')])).toBe('M = (q · L²) / 8');
    expect(formulaToText(['x = ', frac('x₀', 'k')])).toBe('x = x₀ / k');
    expect(formulaToText(['S = ', frac('a + b', '2'), ' · h'])).toBe('S = (a + b) / 2 · h');
  });
});
