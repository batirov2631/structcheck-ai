/** Площадь круга по диаметру. */

import { num } from './engine';
import { frac } from './formula';
import { LENGTH_TO_M } from './photo-units';
import type { CalculatorDef } from './types';

export const areaCircle: CalculatorDef = {
  id: 'area-circle',
  title: 'Площадь круга',
  topic: 'geometry',
  description: 'S = π·d²/4, по диаметру',
  formula: 'S = π · d² / 4 · длина окружности = π · d',
  fields: [{ kind: 'number', key: 'd', label: 'Диаметр d', unit: 'м', photoUnits: LENGTH_TO_M }],
  outputs: [
    { key: 'S', label: 'Площадь S', unit: 'м²', digits: 5 },
    { key: 'C', label: 'Длина окружности', unit: 'м', digits: 4 },
  ],
  compute: ({ d }) => {
    const D = d as number;
    return { S: (Math.PI * D * D) / 4, C: Math.PI * D };
  },
  steps: ({ d }, v) => [
    {
      title: 'Площадь круга',
      formula: ['S = ', frac('π · d²', '4')],
      substituted: ['S = ', frac(`3,14159 · ${num(d as number)}²`, '4')],
      value: v.S,
      unit: 'м²',
      digits: 5,
      outputKey: 'S',
    },
    {
      title: 'Длина окружности',
      formula: ['C = π · d'],
      substituted: [`C = 3,14159 · ${num(d as number)}`],
      value: v.C,
      unit: 'м',
      digits: 4,
      outputKey: 'C',
    },
  ],
  // d = 0,5 м: S = 3,14159 · 0,25 / 4 = 0,19635 м²; C = 3,14159 · 0,5 = 1,5708 м
  example: { input: { d: '0,5' }, expected: { S: 0.19635, C: 1.5708 } },
};
