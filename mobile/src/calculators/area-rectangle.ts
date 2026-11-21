/** Площадь прямоугольника. Образец простого калькулятора. */

import type { CalculatorDef } from './types';

export const areaRectangle: CalculatorDef = {
  id: 'area-rectangle',
  title: 'Площадь прямоугольника',
  topic: 'geometry',
  description: 'S = a · b',
  formula: 'S = a · b',
  fields: [
    { kind: 'number', key: 'a', label: 'Сторона a', unit: 'м' },
    { kind: 'number', key: 'b', label: 'Сторона b', unit: 'м' },
  ],
  outputs: [{ key: 'S', label: 'Площадь S', unit: 'м²', digits: 4 }],
  compute: ({ a, b }) => ({ S: (a as number) * (b as number) }),
  // 6 · 4,5 = 27 м²
  example: { input: { a: '6', b: '4,5' }, expected: { S: 27 } },
};
