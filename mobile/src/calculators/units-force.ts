/**
 * Перевод силы: Н ↔ кН ↔ кгс ↔ тс.
 * 1 кгс = 9,80665 Н (по определению кгс), 1 тс = 1000 кгс = 9,80665 кН.
 */

import { makeConverter, STANDARD_GRAVITY } from './engine';

export const unitsForce = makeConverter({
  id: 'units-force',
  title: 'Сила: кН ↔ тс ↔ кгс',
  description: 'Перевод сосредоточенных сил и нагрузок',
  formula: '1 кгс = 9,80665 Н · 1 тс = 1000 кгс = 9,80665 кН',
  units: [
    { value: 'kN', label: 'кН', factor: 1000 },
    { value: 'tf', label: 'тс', factor: 1000 * STANDARD_GRAVITY },
    { value: 'kgf', label: 'кгс', factor: STANDARD_GRAVITY },
    { value: 'N', label: 'Н', factor: 1 },
  ],
  baseLabel: 'Н',
  initialUnit: 'kN',
  notes: ['Перевод точный. В инженерной практике часто округляют: 1 тс ≈ 10 кН.'],
  // 5 тс = 5 · 9,80665 = 49,03325 кН = 5000 кгс = 49 033,25 Н
  example: {
    input: { value: '5', from: 'tf' },
    expected: { kN: 49.03325, tf: 5, kgf: 5000, N: 49033.25 },
  },
});
