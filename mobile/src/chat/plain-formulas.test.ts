import { describe, expect, it } from 'vitest';

import { plainFormulas } from './plain-formulas';

describe('формулы в ответах ИИ — обычным текстом', () => {
  it('индексы: $V_{Ed}$ → VEd, $A_v$ → Av', () => {
    expect(plainFormulas('Проверка: $V_{Ed} \\le V_{pl,Rd}$, где $A_v$ — площадь среза.')).toBe(
      'Проверка: VEd ≤ Vpl,Rd, где Av — площадь среза.',
    );
  });

  it('греческие буквы, дробь, корень, степень', () => {
    expect(plainFormulas('$$V_{pl,Rd} = \\frac{A_v (f_y / \\sqrt{3})}{\\gamma_{M0}}$$')).toBe('Vpl,Rd = (Av (fy / √3))/γM0');
    expect(plainFormulas('$W = b h^2 / 6$')).toBe('W = b h² / 6');
    expect(plainFormulas('$\\eta = 1{,}0$')).toBe('η = 1,0');
  });

  it('\\text и \\mathrm — просто текст; \\( … \\) тоже формула', () => {
    expect(plainFormulas('\\(M_{\\text{Ed}} = 120\\,\\text{кН·м}\\)')).toBe('MEd = 120 кН·м');
  });

  it('обозначения без $ тоже чистятся: V_{Ed}, \\gamma_{M0}', () => {
    expect(plainFormulas('Принято \\gamma_{M0} = 1,00 и V_{Ed} = 50 кН')).toBe('Принято γM0 = 1,00 и VEd = 50 кН');
  });

  it('обычный текст и пункты норм не меняются', () => {
    const t = 'См. СП РК EN 1993-1-1, п. 6.2.6(3). Цена 5 $ не формула.';
    expect(plainFormulas(t)).toBe(t);
  });
});
