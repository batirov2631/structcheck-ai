/**
 * Уклон: % ↔ градусы ↔ промилле. Уклон — тангенс угла:
 * i = h / L; i% = tg(α) · 100; i‰ = tg(α) · 1000; α = arctg(i).
 */

import { num } from './engine';
import { frac } from './formula';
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
  steps: ({ value, from }, v) => {
    const x = num(value as number);
    const tan = v.percent / 100;
    const first =
      from === 'degrees'
        ? { formula: ['tg α = tg(α)'], substituted: [`tg α = tg ${x}°`] }
        : from === 'permille'
          ? { formula: ['tg α = ', frac('i, ‰', '1000')], substituted: ['tg α = ', frac(x, '1000')] }
          : { formula: ['tg α = ', frac('i, %', '100')], substituted: ['tg α = ', frac(x, '100')] };
    const t = num(tan);
    return [
      { title: 'Уклон — это тангенс угла наклона', ...first, value: tan, digits: 6 },
      {
        title: 'В процентах',
        formula: ['i = tg α · 100'],
        substituted: [`i = ${t} · 100`],
        value: v.percent,
        unit: '%',
        outputKey: 'percent',
      },
      {
        title: 'В градусах',
        formula: ['α = arctg(tg α)'],
        substituted: [`α = arctg ${t}`],
        value: v.degrees,
        unit: '°',
        outputKey: 'degrees',
      },
      {
        title: 'В промилле',
        formula: ['i = tg α · 1000'],
        substituted: [`i = ${t} · 1000`],
        value: v.permille,
        unit: '‰',
        digits: 2,
        outputKey: 'permille',
      },
      {
        title: 'Перепад на 1 м длины',
        formula: ['Δh = tg α · 1000 мм'],
        substituted: [`Δh = ${t} · 1000`],
        value: v.perMeter,
        unit: 'мм',
        digits: 1,
        outputKey: 'perMeter',
      },
    ];
  },
  // 10 %: tg α = 0,1 → α = arctg 0,1 = 5,711°; 100 ‰; на 1 м — 100 мм
  example: {
    input: { value: '10', from: 'percent' },
    expected: { percent: 10, degrees: 5.7106, permille: 100, perMeter: 100 },
  },
};
