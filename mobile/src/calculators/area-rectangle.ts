/** Площадь прямоугольника. Образец простого калькулятора. */

import { num } from './engine';
import { LENGTH_TO_M } from './photo-units';
import type { CalculatorDef } from './types';

export const areaRectangle: CalculatorDef = {
  id: 'area-rectangle',
  title: 'Площадь прямоугольника',
  topic: 'geometry',
  description: 'S = a · b',
  formula: 'S = a · b',
  fields: [
    { kind: 'number', key: 'a', label: 'Сторона a', unit: 'м', photoUnits: LENGTH_TO_M },
    { kind: 'number', key: 'b', label: 'Сторона b', unit: 'м', photoUnits: LENGTH_TO_M },
  ],
  outputs: [{ key: 'S', label: 'Площадь S', unit: 'м²', digits: 4 }],
  compute: ({ a, b }) => ({ S: (a as number) * (b as number) }),
  steps: ({ a, b }, v) => [
    {
      title: 'Площадь',
      formula: ['S = a · b'],
      substituted: [`S = ${num(a as number)} · ${num(b as number)}`],
      value: v.S,
      unit: 'м²',
      digits: 4,
      outputKey: 'S',
    },
  ],
  // 6 · 4,5 = 27 м²
  example: { input: { a: '6', b: '4,5' }, expected: { S: 27 } },
};
