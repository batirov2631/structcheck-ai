/** Перевод момента: кН·м ↔ тс·м ↔ кгс·м. 1 тс·м = 9,80665 кН·м. */

import { makeConverter, STANDARD_GRAVITY } from './engine';

export const unitsMoment = makeConverter({
  id: 'units-moment',
  title: 'Момент: кН·м ↔ тс·м',
  description: 'Перевод изгибающих моментов',
  formula: '1 тс·м = 1000 кгс·м = 9,80665 кН·м',
  units: [
    { value: 'kNm', label: 'кН·м', factor: 1000 },
    { value: 'tfm', label: 'тс·м', factor: 1000 * STANDARD_GRAVITY },
    { value: 'kgfm', label: 'кгс·м', factor: STANDARD_GRAVITY },
  ],
  baseLabel: 'Н·м',
  initialUnit: 'kNm',
  notes: ['Перевод точный. В практике часто округляют: 1 тс·м ≈ 10 кН·м.'],
  // 10 тс·м = 10 · 9,80665 = 98,0665 кН·м = 10 000 кгс·м
  example: { input: { value: '10', from: 'tfm' }, expected: { kNm: 98.0665, tfm: 10, kgfm: 10000 } },
});
