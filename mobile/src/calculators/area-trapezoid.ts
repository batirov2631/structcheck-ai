/** Площадь трапеции. */

import { LENGTH_TO_M } from './photo-units';
import type { CalculatorDef } from './types';

export const areaTrapezoid: CalculatorDef = {
  id: 'area-trapezoid',
  title: 'Площадь трапеции',
  topic: 'geometry',
  description: 'S = (a + b) / 2 · h',
  formula: 'S = (a + b) / 2 · h',
  fields: [
    { kind: 'number', key: 'a', label: 'Нижнее основание a', unit: 'м', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 'b', label: 'Верхнее основание b', unit: 'м', range: 'nonNegative', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 'h', label: 'Высота h', unit: 'м', photoUnits: LENGTH_TO_M },
  ],
  outputs: [{ key: 'S', label: 'Площадь S', unit: 'м²', digits: 4 }],
  compute: ({ a, b, h }) => ({ S: (((a as number) + (b as number)) / 2) * (h as number) }),
  // (6 + 4) / 2 · 3 = 15 м²
  example: { input: { a: '6', b: '4', h: '3' }, expected: { S: 15 } },
};
