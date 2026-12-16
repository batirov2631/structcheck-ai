import { describe, expect, it } from 'vitest';

import {
  answerText,
  decimalsOf,
  numberFromText,
  parseSolveBody,
  rootFits,
  sameNumber,
  splitEquation,
  substitute,
  verifySolution,
  VERIFY_TEXT,
} from './verify-solution';

const roots = (...values: number[]) => ({ kind: 'roots' as const, variable: 'x', values });
const num = (value: number) => ({ kind: 'number' as const, value });

describe('числовое выражение: пересчёт калькулятором', () => {
  it('ИИ прав — «✓ Проверено калькулятором»', () => {
    expect(verifySolution('2×(3,5+1)²−√16', num(36.5))).toEqual({ kind: 'calc-ok', value: 36.5 });
    expect(verifySolution('2*(3.5+1)^2-sqrt(16)', num(36.5)).kind).toBe('calc-ok');
    expect(verifySolution('1/3', num(0.333333)).kind).toBe('calc-ok');
    expect(verifySolution('(1/2)+(1/3)', num(0.833333)).kind).toBe('calc-ok');
    expect(verifySolution('2^10', { kind: 'text', text: '1 024' }).kind).toBe('calc-ok');
  });

  it('ИИ ошибся — «ИИ ошибся, верный ответ: …» с ответом калькулятора', () => {
    const v = verifySolution('2×(3,5+1)²−√16', num(38.5));
    expect(v).toEqual({ kind: 'calc-wrong', value: 36.5 });
    expect(VERIFY_TEXT.calcWrong(36.5)).toBe('ИИ ошибся, верный ответ: 36,5');
    expect(verifySolution('7/2', num(3)).kind).toBe('calc-wrong'); // 3 ≠ 3,5 даже с округлением до целого
    expect(verifySolution('7/2', roots(3.5)).kind).toBe('calc-wrong'); // не число — не ответ на пример
  });

  it('с округлением ИИ: 0,33 ≈ 1/3, но 36 ≠ 36,5', () => {
    expect(sameNumber(0.33, 1 / 3)).toBe(true);
    expect(sameNumber(36, 36.5)).toBe(false);
    expect(sameNumber(-2, -2)).toBe(true);
    expect(decimalsOf(0.333333)).toBe(6);
    expect(decimalsOf(1e-7)).toBe(7);
    expect(numberFromText('x ≈ 1 234,5')).toBe(1234.5);
  });
});

describe('уравнение: подстановка корней', () => {
  it('верный корень — «✓ Проверено подстановкой»', () => {
    expect(verifySolution('2x + 3 = 11', roots(4))).toEqual({ kind: 'subst-ok' });
    expect(verifySolution('2x+3=11', num(4))).toEqual({ kind: 'subst-ok' });
  });

  it('неверный корень — «Ответ не проходит проверку»', () => {
    expect(verifySolution('2x + 3 = 11', roots(5))).toEqual({ kind: 'subst-fail', bad: [5] });
  });

  it('два корня: оба верные; один из двух неверный', () => {
    expect(verifySolution('x^2 - 5x + 6 = 0', roots(2, 3))).toEqual({ kind: 'subst-ok' });
    expect(verifySolution('x² − 5x + 6 = 0', roots(2, 3)).kind).toBe('subst-ok');
    expect(verifySolution('x^2-5*x+6=0', roots(2, 4))).toEqual({ kind: 'subst-fail', bad: [4] });
  });

  it('округлённый корень: √2 ≈ 1,414214 подходит, 1,5 — нет', () => {
    const eq = splitEquation('x^2 = 2')!;
    expect(rootFits(eq, 1.414214)).toBe(true);
    expect(rootFits(eq, -1.414214)).toBe(true);
    expect(rootFits(eq, 1.5)).toBe(false);
    expect(rootFits(eq, 1)).toBe(false);
  });

  it('нет корней — проверить подстановкой нельзя («Решение ИИ — проверьте»)', () => {
    expect(verifySolution('x^2 + 1 = 0', roots())).toEqual({ kind: 'unchecked' });
    expect(answerText(roots())).toBe('Нет действительных корней');
  });

  it('корень, на котором части не считаются (деление на ноль), — не подходит', () => {
    expect(verifySolution('1/x = 0', roots(0)).kind).toBe('subst-fail');
  });

  it('подстановка не трогает sqrt, pi; переменная — одна буква', () => {
    expect(substitute('2x+sqrt(x)+pi', 'x', -4)).toBe('2(-4)+sqrt((-4))+pi');
    expect(splitEquation('2x+3=11')).toEqual({ left: '2x+3', right: '11', variable: 'x' });
    expect(splitEquation('x + y = 3')).toBeNull(); // две переменные
    expect(splitEquation('sin(x) = 0,5')).toBeNull(); // градусы или радианы — неясно
    expect(splitEquation('2x + 3 > 11')).toBeNull();
  });
});

describe('проверить нельзя — «Решение ИИ — проверьте»', () => {
  it('системы, производные, интегралы, текстовые задачи', () => {
    expect(verifySolution('x + y = 5; x − y = 1', { kind: 'text', text: 'x = 3, y = 2' }).kind).toBe('unchecked');
    expect(verifySolution('(x^3)\'', { kind: 'text', text: '3x²' }).kind).toBe('unchecked');
    expect(verifySolution('∫ x dx', { kind: 'text', text: 'x²/2 + C' }).kind).toBe('unchecked');
    expect(verifySolution('Поезд прошёл 120 км за 2 ч. Найдите скорость', num(60)).kind).toBe('unchecked');
  });
});

describe('разбор ответа сервера /api/math-solve', () => {
  it('число, корни, текст', () => {
    expect(parseSolveBody({ steps: ['a', 'b'], answer: { kind: 'number', value: 36.5 } })).toEqual({ steps: ['a', 'b'], answer: num(36.5) });
    expect(parseSolveBody({ steps: [], answer: { kind: 'roots', variable: 'x', values: [2, 3] } })?.answer).toEqual(roots(2, 3));
    expect(parseSolveBody({ steps: ['s'], answer: { kind: 'text', text: ' 60 км/ч ' } })?.answer).toEqual({ kind: 'text', text: '60 км/ч' });
  });

  it('мусор — null; странная переменная — x; пустые шаги убираются', () => {
    expect(parseSolveBody(null)).toBeNull();
    expect(parseSolveBody({ steps: ['a'] })).toBeNull();
    expect(parseSolveBody({ answer: { kind: 'number', value: 'сорок' } })).toBeNull();
    expect(parseSolveBody({ answer: { kind: 'roots', variable: 'икс', values: [1] } })?.answer).toEqual(roots(1));
    expect(parseSolveBody({ steps: ['', 'a', 5], answer: { kind: 'number', value: 1 } })?.steps).toEqual(['a']);
  });

  it('итог крупно', () => {
    expect(answerText(num(36.5))).toBe('36,5');
    expect(answerText({ kind: 'number', value: 80, unit: 'км/ч' })).toBe('80 км/ч');
    expect(parseSolveBody({ steps: [], answer: { kind: 'number', value: 80, unit: 'км/ч' } })?.answer).toEqual({ kind: 'number', value: 80, unit: 'км/ч' });
    expect(answerText(roots(4))).toBe('x = 4');
    expect(answerText(roots(2, 3))).toBe('x₁ = 2; x₂ = 3');
  });
});
