/** Перевод длины: м ↔ см ↔ мм. */

import { makeConverter } from './engine';

export const unitsLength = makeConverter({
  id: 'units-length',
  title: 'Длина: м ↔ см ↔ мм',
  description: 'Перевод размеров',
  formula: '1 м = 100 см = 1000 мм',
  units: [
    { value: 'm', label: 'м', factor: 1 },
    { value: 'cm', label: 'см', factor: 0.01 },
    { value: 'mm', label: 'мм', factor: 0.001 },
  ],
  baseLabel: 'м',
  initialUnit: 'mm',
  // 1500 мм = 150 см = 1,5 м
  example: { input: { value: '1500', from: 'mm' }, expected: { m: 1.5, cm: 150, mm: 1500 } },
});
