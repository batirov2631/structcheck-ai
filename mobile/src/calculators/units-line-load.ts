/** Перевод распределённой нагрузки: кН/м ↔ тс/м ↔ кгс/м. 1 тс/м = 9,80665 кН/м. */

import { makeConverter, STANDARD_GRAVITY } from './engine';

export const unitsLineLoad = makeConverter({
  id: 'units-line-load',
  title: 'Нагрузка на метр: кН/м ↔ тс/м',
  description: 'Перевод погонной (распределённой) нагрузки',
  formula: '1 тс/м = 1000 кгс/м = 9,80665 кН/м',
  units: [
    { value: 'kNm', label: 'кН/м', factor: 1000 },
    { value: 'tfm', label: 'тс/м', factor: 1000 * STANDARD_GRAVITY },
    { value: 'kgfm', label: 'кгс/м', factor: STANDARD_GRAVITY },
  ],
  baseLabel: 'Н/м',
  initialUnit: 'kNm',
  notes: ['Перевод точный. В практике часто округляют: 1 тс/м ≈ 10 кН/м.'],
  // 1 тс/м = 9,80665 кН/м = 1000 кгс/м
  example: { input: { value: '1', from: 'tfm' }, expected: { kNm: 9.80665, tfm: 1, kgfm: 1000 } },
});
