/** Объём бетона для плиты: длина × ширина × толщина. Только геометрия, без запаса. */

import type { CalculatorDef } from './types';

export const concreteSlab: CalculatorDef = {
  id: 'concrete-slab',
  title: 'Объём бетона: плита',
  topic: 'geometry',
  description: 'V = длина · ширина · толщина',
  formula: 'V = L · B · t',
  fields: [
    { kind: 'number', key: 'L', label: 'Длина L', unit: 'м' },
    { kind: 'number', key: 'B', label: 'Ширина B', unit: 'м' },
    { kind: 'number', key: 't', label: 'Толщина t', unit: 'м', hint: '200 мм = 0,2 м' },
  ],
  outputs: [{ key: 'V', label: 'Объём бетона V', unit: 'м³', digits: 3 }],
  compute: ({ L, B, t }) => ({ V: (L as number) * (B as number) * (t as number) }),
  notes: ['Только геометрический объём, без запаса на потери и уплотнение.'],
  // 6 · 4 · 0,2 = 4,8 м³
  example: { input: { L: '6', B: '4', t: '0,2' }, expected: { V: 4.8 } },
};
