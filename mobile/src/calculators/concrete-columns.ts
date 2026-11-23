/** Объём бетона для столбчатых фундаментов: a × b × h × количество. */

import { COUNT, LENGTH_TO_M } from './photo-units';
import type { CalculatorDef } from './types';

export const concreteColumns: CalculatorDef = {
  id: 'concrete-columns',
  title: 'Объём бетона: столбчатый фундамент',
  topic: 'geometry',
  description: 'V = a · b · h · количество',
  formula: 'V₁ = a · b · h · V = V₁ · n',
  fields: [
    { kind: 'number', key: 'a', label: 'Длина подошвы a', unit: 'м', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 'b', label: 'Ширина подошвы b', unit: 'м', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 'h', label: 'Высота h', unit: 'м', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 'n', label: 'Количество n', unit: 'шт', integer: true, initial: '1', photoUnits: COUNT, photoDefaultUnit: 'шт' },
  ],
  outputs: [
    { key: 'V1', label: 'Объём одного V₁', unit: 'м³', digits: 3 },
    { key: 'V', label: 'Объём всех V', unit: 'м³', digits: 3 },
  ],
  compute: ({ a, b, h, n }) => {
    const one = (a as number) * (b as number) * (h as number);
    return { V1: one, V: one * (n as number) };
  },
  notes: ['Простой столб-призма, без ступеней и подколонника. Без запаса на потери.'],
  // 1,2 · 1,2 · 0,5 = 0,72 м³; × 12 = 8,64 м³
  example: { input: { a: '1,2', b: '1,2', h: '0,5', n: '12' }, expected: { V1: 0.72, V: 8.64 } },
};
