/** Объём бетона для плиты: длина × ширина × толщина. Только геометрия, без запаса. */

import { num } from './engine';
import { LENGTH_TO_M } from './photo-units';
import type { CalculatorDef } from './types';

export const concreteSlab: CalculatorDef = {
  id: 'concrete-slab',
  title: 'Объём бетона: плита',
  topic: 'geometry',
  description: 'V = длина · ширина · толщина',
  formula: 'V = L · B · t',
  fields: [
    { kind: 'number', key: 'L', label: 'Длина L', unit: 'м', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 'B', label: 'Ширина B', unit: 'м', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 't', label: 'Толщина t', unit: 'м', hint: '200 мм = 0,2 м', photoUnits: LENGTH_TO_M },
  ],
  outputs: [{ key: 'V', label: 'Объём бетона V', unit: 'м³', digits: 3 }],
  compute: ({ L, B, t }) => ({ V: (L as number) * (B as number) * (t as number) }),
  steps: ({ L, B, t }, v) => [
    {
      title: 'Объём бетона',
      formula: ['V = L · B · t'],
      substituted: [`V = ${num(L as number)} · ${num(B as number)} · ${num(t as number)}`],
      value: v.V,
      unit: 'м³',
      outputKey: 'V',
    },
  ],
  notes: ['Только геометрический объём, без запаса на потери и уплотнение.'],
  // 6 · 4 · 0,2 = 4,8 м³
  example: { input: { L: '6', B: '4', t: '0,2' }, expected: { V: 4.8 } },
};
