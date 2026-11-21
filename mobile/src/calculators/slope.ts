/**
 * Уклон: % ↔ градусы ↔ промилле. Уклон — тангенс угла:
 * i = h / L; i% = tg(α) · 100; i‰ = tg(α) · 1000; α = arctg(i).
 */

import type { CalculatorDef } from './types';

const DEG = Math.PI / 180;

export const slope: CalculatorDef = {
  id: 'slope',
  title: 'Уклон: % ↔ градусы ↔ промилле',
  topic: 'slopes',
  description: 'Перевод уклона кровли, пандуса, трубы',
  formula: 'i% = tg α · 100 · i‰ = tg α · 1000 · α = arctg(i)',
  fields: [
    { kind: 'number', key: 'value', label: 'Уклон', range: 'nonNegative' },
    {
      kind: 'choice',
      key: 'from',
      label: 'В чём задан',
      options: [
        { value: 'percent', label: '%' },
        { value: 'degrees', label: 'градусы' },
        { value: 'permille', label: '‰' },
      ],
      initial: 'percent',
    },
  ],
  outputs: [
    { key: 'percent', label: 'В процентах', unit: '%', digits: 3 },
    { key: 'degrees', label: 'В градусах', unit: '°', digits: 3 },
    { key: 'permille', label: 'В промилле', unit: '‰', digits: 2 },
    { key: 'perMeter', label: 'Перепад на 1 м длины', unit: 'мм', digits: 1 },
  ],
  compute: ({ value, from }) => {
    const v = value as number;
    let tan: number;
    if (from === 'degrees') {
      if (v >= 90) throw new Error('Угол должен быть меньше 90°');
      tan = Math.tan(v * DEG);
    } else {
      tan = from === 'permille' ? v / 1000 : v / 100;
    }
    return {
      percent: tan * 100,
      degrees: Math.atan(tan) / DEG,
      permille: tan * 1000,
      perMeter: tan * 1000,
    };
  },
  // 10 %: tg α = 0,1 → α = arctg 0,1 = 5,711°; 100 ‰; на 1 м — 100 мм
  example: {
    input: { value: '10', from: 'percent' },
    expected: { percent: 10, degrees: 5.7106, permille: 100, perMeter: 100 },
  },
};
