import { describe, expect, it } from 'vitest';

import { EMPTY_INPUT, pressKey, toggleSign, type CalcKey, type InputState } from './calc-input';
import { calculate } from './expression';

const type = (keys: CalcKey[], from: InputState = EMPTY_INPUT) => keys.reduce(pressKey, from).expr;

describe('кнопки калькулятора', () => {
  it('цифры, запятая, знаки', () => {
    expect(type(['1', '2', ',', '5', '+', '3'])).toBe('12,5+3');
    expect(type([',', '5'])).toBe('0,5');
    expect(type(['1', ',', '2', ','])).toBe('1,2'); // вторая запятая в числе не ставится
  });

  it('знак после знака заменяется, минус после × — отрицательное число', () => {
    expect(type(['5', '+', '×'])).toBe('5×');
    expect(type(['5', '×', '−', '2'])).toBe('5×−2');
    expect(type(['5', '×', '−', '+'])).toBe('5+');
    expect(type(['+'])).toBe('0+');
    expect(type(['−', '3'])).toBe('−3');
  });

  it('функции открывают скобку, ⌫ стирает функцию целиком', () => {
    expect(type(['sin', '3', '0', ')'])).toBe('sin(30)');
    expect(type(['2', '×', 'sin', '⌫'])).toBe('2×');
    expect(type(['2', 'ⁿ√', '⌫'])).toBe('2');
  });

  it('лишняя «)» не ставится', () => {
    expect(type(['5', ')'])).toBe('5');
    expect(type(['(', ')'])).toBe('(');
  });

  it('после «=»: цифра — новое выражение, знак — продолжает результат', () => {
    const done: InputState = { expr: '14', justEvaluated: true };
    expect(type(['3'], done)).toBe('3');
    expect(type(['+', '1'], done)).toBe('14+1');
    expect(type(['⌫'], done)).toBe('');
  });

  it('± меняет знак последнего числа и считается верно', () => {
    expect(toggleSign('12+5')).toBe('12+(−5');
    expect(toggleSign('12+(−5')).toBe('12+5');
    expect(toggleSign('')).toBe('(−');
    const r = calculate(toggleSign('12+5') + ')');
    expect(r.ok && r.value).toBe(7);
  });
});
