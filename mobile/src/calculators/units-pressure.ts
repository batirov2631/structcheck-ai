/**
 * Перевод давления и напряжения: МПа ↔ кПа ↔ кгс/см² ↔ тс/м².
 * 1 МПа = 1 Н/мм², 1 кПа = 1 кН/м²; 1 кгс/см² = 9,80665 Н / 10⁻⁴ м² = 98 066,5 Па.
 */

import { makeConverter, STANDARD_GRAVITY } from './engine';

export const unitsPressure = makeConverter({
  id: 'units-pressure',
  title: 'Давление и напряжение: МПа ↔ кгс/см²',
  description: 'МПа (Н/мм²), кПа (кН/м²), кгс/см², тс/м²',
  formula: '1 МПа = 1 Н/мм² · 1 кПа = 1 кН/м² · 1 кгс/см² = 0,0980665 МПа',
  units: [
    { value: 'MPa', label: 'МПа (Н/мм²)', factor: 1e6 },
    { value: 'kPa', label: 'кПа (кН/м²)', factor: 1e3 },
    { value: 'kgfcm2', label: 'кгс/см²', factor: STANDARD_GRAVITY / 1e-4 },
    { value: 'tfm2', label: 'тс/м²', factor: 1000 * STANDARD_GRAVITY },
  ],
  baseLabel: 'Па',
  initialUnit: 'MPa',
  notes: ['Перевод точный. В практике часто округляют: 1 кгс/см² ≈ 0,1 МПа.'],
  // 2 МПа = 2 000 000 Па; / 98 066,5 = 20,3943 кгс/см²; = 2000 кПа; / 9806,65 = 203,943 тс/м²
  example: {
    input: { value: '2', from: 'MPa' },
    expected: { MPa: 2, kPa: 2000, kgfcm2: 20.394324, tfm2: 203.94324 },
  },
});
