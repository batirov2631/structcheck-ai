import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { calculate, ERR, formatNumber, openParens, preview, toDisplayExpression } from './expression';

const v = (s: string, mode: 'deg' | 'rad' = 'deg') => {
  const r = calculate(s, mode);
  if (!r.ok) throw new Error(`${s}: ${r.error}`);
  return r.value;
};
const err = (s: string, mode: 'deg' | 'rad' = 'deg') => {
  const r = calculate(s, mode);
  return r.ok ? `ok ${r.value}` : r.error;
};

describe('калькулятор: порядок операций и скобки', () => {
  it('умножение и деление раньше сложения', () => {
    expect(v('2+3×4')).toBe(14);
    expect(v('10−6÷3')).toBe(8);
    expect(v('2*3+4/2-1')).toBe(7);
    expect(v('8÷4÷2')).toBe(1); // слева направо
    expect(v('10−3−2')).toBe(5);
  });

  it('скобки', () => {
    expect(v('(2+3)×4')).toBe(20);
    expect(v('2×(3+(4−1))')).toBe(12);
  });

  it('умножение без знака', () => {
    expect(v('2(3+1)')).toBe(8);
    expect(v('(1+1)(2+2)')).toBe(8);
    expect(v('2π')).toBeCloseTo(2 * Math.PI, 10);
    expect(v('2√9')).toBe(6);
  });

  it('десятичная запятая и точка', () => {
    expect(v('0,1+0,2')).toBe(0.3); // без «хвоста» 0,30000000000000004
    expect(v('1.5×2')).toBe(3);
  });

  it('унарный минус', () => {
    expect(v('−5+2')).toBe(-3);
    expect(v('3×−2')).toBe(-6);
    expect(v('−(2+3)')).toBe(-5);
  });
});

describe('калькулятор: степени и корни', () => {
  it('x² и xʸ', () => {
    expect(v('3²')).toBe(9);
    expect(v('2^10')).toBe(1024);
    expect(v('2^3^2')).toBe(512); // справа налево: 2^9
    expect(v('−2²')).toBe(-4); // как в математике
    expect(v('(−2)²')).toBe(4);
    expect(v('2^−1')).toBe(0.5);
    expect(v('2+3²×2')).toBe(20);
  });

  it('√ и ⁿ√', () => {
    expect(v('√16')).toBe(4);
    expect(v('√(9+16)')).toBe(5);
    expect(v('√9+1')).toBe(4);
    expect(v('27ⁿ√3')).toBe(3);
    expect(v('16ⁿ√4')).toBe(2);
    expect(v('−8ⁿ√3')).toBe(-2); // −(8ⁿ√3)
    expect(v('(−8)ⁿ√3')).toBe(-2); // корень нечётной степени из отрицательного
    expect(v('sqrt(2)^2')).toBe(2);
  });
});

describe('калькулятор: проценты (как на iPhone)', () => {
  it('a + b% и a − b% — от a', () => {
    expect(v('200+10%')).toBe(220);
    expect(v('200−10%')).toBe(180);
  });
  it('× и ÷ — сотые доли', () => {
    expect(v('50×10%')).toBe(5);
    expect(v('10%')).toBe(0.1);
    expect(v('20÷50%')).toBe(40);
  });
});

describe('калькулятор: тригонометрия, логарифмы, константы', () => {
  it('градусы', () => {
    expect(v('sin(30)')).toBe(0.5);
    expect(v('cos(60)')).toBe(0.5);
    expect(v('tan(45)')).toBe(1);
    expect(v('sin(180)')).toBe(0);
    expect(v('cos(90)')).toBe(0);
    expect(v('sin(−90)')).toBe(-1);
  });
  it('радианы', () => {
    expect(v('sin(π÷2)', 'rad')).toBe(1);
    expect(v('cos(π)', 'rad')).toBe(-1);
    expect(v('sin(30)', 'rad')).toBeCloseTo(Math.sin(30), 10);
  });
  it('log, ln, e, π', () => {
    expect(v('log(1000)')).toBe(3);
    expect(v('ln(e)')).toBe(1);
    expect(v('ln(e^2)')).toBe(2);
    expect(v('π')).toBeCloseTo(Math.PI, 10);
  });
});

describe('калькулятор: понятные ошибки', () => {
  it('деление на ноль', () => {
    expect(err('5÷0')).toBe(ERR.divZero);
    expect(err('1÷(2−2)')).toBe(ERR.divZero);
    expect(err('0^−1')).toBe(ERR.divZero);
  });
  it('корень из отрицательного', () => {
    expect(err('√−4')).toBe(ERR.negRoot);
    expect(err('√(1−5)')).toBe(ERR.negRoot);
    expect(err('(−16)ⁿ√4')).toBe(ERR.negRoot);
  });
  it('скобки', () => {
    expect(err('(2+3')).toBe(ERR.unclosed);
    expect(err('2+3)')).toBe(ERR.extraClose);
    expect(err('()')).toBe(ERR.incomplete);
  });
  it('логарифм, tan, степень', () => {
    expect(err('log(0)')).toBe(ERR.log);
    expect(err('ln(−1)')).toBe(ERR.log);
    expect(err('tan(90)')).toBe(ERR.tan);
    expect(err('tan(π÷2)', 'rad')).toBe(ERR.tan);
    expect(err('(−8)^0,5')).toBe(ERR.negPow);
    expect(err('5ⁿ√0')).toBe(ERR.rootIndex);
  });
  it('незаконченное, пустое, слишком большое', () => {
    expect(err('5+')).toBe(ERR.incomplete);
    expect(err('')).toBe(ERR.empty);
    expect(err('10^400')).toBe(ERR.tooBig);
    expect(err('1,2,3')).toBe('Лишняя запятая в числе');
  });
});

describe('калькулятор: без eval', () => {
  it('любой «код» — непонятный символ, а не выполнение', () => {
    expect(err('alert(1)')).toMatch(/^Непонятный символ/);
    expect(err('constructor')).toMatch(/^Непонятный символ/);
    expect(err('globalThis.x=1')).toMatch(/^Непонятный символ/);
    expect(err('1;2')).toMatch(/^Непонятный символ/);
    expect(err('`1`')).toMatch(/^Непонятный символ/);
    expect(err('x=2')).toMatch(/^Непонятный символ/);
  });

  it('в коде разборщика нет eval и Function', () => {
    const src = readFileSync(join(__dirname, 'expression.ts'), 'utf8')
      // комментарии не считаем: в шапке файла написано «НИКАКОГО eval и Function»
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(src).not.toMatch(/\beval\s*\(/);
    expect(src).not.toMatch(/\bFunction\s*\(/);
    expect(src).not.toMatch(/new\s+Function/);
  });
});

describe('калькулятор: предпросмотр и вывод', () => {
  it('недописанные скобки закрываются в предпросмотре, незаконченное — null', () => {
    expect(openParens('2×(3+(1')).toBe(2);
    expect(preview('2×(3+1')).toBe(8);
    expect(preview('sin(30')).toBe(0.5);
    expect(preview('5+')).toBeNull();
    expect(preview('')).toBeNull();
    expect(preview('5÷0')).toBeNull();
  });

  it('формат числа: запятая, пробелы между тысячами, степень десяти', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(1234567.5)).toBe('1 234 567,5');
    expect(formatNumber(-0.25)).toBe('−0,25');
    expect(formatNumber(1 / 3)).toBe('0,3333333333');
    expect(formatNumber(1.5e15)).toBe('1,5·10¹⁵');
    expect(formatNumber(2e-9)).toBe('2·10⁻⁹');
  });

  it('выражение с фото — в вид калькулятора', () => {
    expect(toDisplayExpression('2*(3.5+1)/4 - sqrt(16)')).toBe('2×(3,5+1)÷4−√(16)');
    expect(v(toDisplayExpression('2*(3.5+1)/4 - sqrt(16)'))).toBe(-1.75);
    expect(toDisplayExpression('pi*2^3')).toBe('π×2^3');
    expect(toDisplayExpression('2*(3.5+1)^2')).toBe('2×(3,5+1)²');
    expect(toDisplayExpression('2^25')).toBe('2^25');
  });
});
