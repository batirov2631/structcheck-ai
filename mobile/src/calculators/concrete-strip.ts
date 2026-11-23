/** Объём бетона для ленточного фундамента: длина ленты × ширина × высота. */

import { num } from './engine';
import { LENGTH_TO_M } from './photo-units';
import type { CalculatorDef } from './types';

export const concreteStrip: CalculatorDef = {
  id: 'concrete-strip',
  title: 'Объём бетона: ленточный фундамент',
  topic: 'geometry',
  description: 'V = общая длина ленты · ширина · высота',
  formula: 'V = L · b · h',
  fields: [
    {
      kind: 'number',
      key: 'L',
      label: 'Общая длина ленты L',
      unit: 'м',
      hint: 'Сумма длин всех участков (по оси). Для коробки 10 × 8 м: 2·(10 + 8) = 36 м',
      photoUnits: LENGTH_TO_M,
    },
    { kind: 'number', key: 'b', label: 'Ширина ленты b', unit: 'м', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 'h', label: 'Высота ленты h', unit: 'м', photoUnits: LENGTH_TO_M },
  ],
  outputs: [{ key: 'V', label: 'Объём бетона V', unit: 'м³', digits: 3 }],
  compute: ({ L, b, h }) => ({ V: (L as number) * (b as number) * (h as number) }),
  steps: ({ L, b, h }, v) => [
    {
      title: 'Объём бетона',
      formula: ['V = L · b · h'],
      substituted: [`V = ${num(L as number)} · ${num(b as number)} · ${num(h as number)}`],
      value: v.V,
      unit: 'м³',
      outputKey: 'V',
    },
  ],
  notes: ['Только геометрический объём, без запаса на потери. Пересечения лент по оси считаются один раз.'],
  // 36 · 0,4 · 1,2 = 17,28 м³
  example: { input: { L: '36', b: '0,4', h: '1,2' }, expected: { V: 17.28 } },
};
