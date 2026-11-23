/**
 * Балка: реакции, поперечная сила, момент, прогиб. Строительная механика (сопромат),
 * без проверок по нормам. Сам расчёт — в core/beam (проверен своими тестами).
 */

import { calcSimplySupportedUdl } from '../core/beam/simplySupportedUdl';
import { num } from './engine';
import { frac } from './formula';
import { INERTIA_TO_CM4, LENGTH_TO_M, LINE_LOAD_TO_KN_PER_M, MODULUS_TO_MPA } from './photo-units';
import type { CalculatorDef } from './types';

export const beam: CalculatorDef = {
  id: 'beam-udl',
  title: 'Балка: момент, поперечная сила, прогиб',
  topic: 'mechanics',
  description: 'Шарнирно опёртая балка, равномерная нагрузка по всему пролёту',
  formula: 'R = qL/2 · Q_max = qL/2 · M_max = qL²/8 · f = 5qL⁴/(384·E·I)',
  fields: [
    { kind: 'number', key: 'q', label: 'Нагрузка q', unit: 'кН/м', range: 'nonNegative', photoUnits: LINE_LOAD_TO_KN_PER_M },
    { kind: 'number', key: 'L', label: 'Пролёт L', unit: 'м', photoUnits: LENGTH_TO_M },
    {
      kind: 'number',
      key: 'E',
      label: 'Модуль упругости E',
      unit: 'МПа',
      hint: 'Модуль упругости материала — из норм или методички',
      photoUnits: MODULUS_TO_MPA,
    },
    {
      kind: 'number',
      key: 'I',
      label: 'Момент инерции сечения I',
      unit: 'см⁴',
      hint: 'Из сортамента или расчёта сечения',
      photoUnits: INERTIA_TO_CM4,
    },
  ],
  outputs: [
    { key: 'R', label: 'Реакции опор R_A = R_B', unit: 'кН' },
    { key: 'V', label: 'Поперечная сила Q_max (у опор)', unit: 'кН' },
    { key: 'M', label: 'Изгибающий момент M_max (середина)', unit: 'кН·м' },
    { key: 'f', label: 'Прогиб в середине f', unit: 'мм', digits: 2 },
  ],
  compute: ({ q, L, E, I }) => {
    const r = calcSimplySupportedUdl({
      q_kN_per_m: q as number,
      L_m: L as number,
      E_MPa: E as number,
      I_cm4: I as number,
    });
    return { R: r.R_A_kN, V: r.V_max_kN, M: r.M_max_kNm, f: r.f_mid_mm };
  },
  steps: ({ q, L, E, I }, v) => {
    const [qq, LL, EE, II] = [q, L, E, I].map((x) => num(x as number));
    // E (МПа = 1000 кН/м²) · I (см⁴ = 10⁻⁸ м⁴) → кН·м²: множитель 10⁻⁵.
    const EI = (E as number) * (I as number) * 1e-5;
    return [
      {
        title: 'Реакции опор R_A = R_B',
        formula: ['R = ', frac('q · L', '2')],
        substituted: ['R = ', frac(`${qq} · ${LL}`, '2')],
        value: v.R,
        unit: 'кН',
        outputKey: 'R',
      },
      {
        title: 'Поперечная сила Q_max (у опор)',
        formula: ['Q_max = R'],
        substituted: [`Q_max = ${num(v.R)}`],
        value: v.V,
        unit: 'кН',
        outputKey: 'V',
      },
      {
        title: 'Изгибающий момент M_max (середина пролёта)',
        formula: ['M = ', frac('q · L²', '8')],
        substituted: ['M = ', frac(`${qq} · ${LL}²`, '8')],
        value: v.M,
        unit: 'кН·м',
        outputKey: 'M',
      },
      {
        title: 'Жёсткость сечения E·I (МПа · см⁴ → кН·м²)',
        formula: ['E·I = E · I · 10⁻⁵'],
        substituted: [`E·I = ${EE} · ${II} · 10⁻⁵`],
        value: EI,
        unit: 'кН·м²',
      },
      {
        title: 'Прогиб в середине f (м → мм: · 1000)',
        formula: ['f = ', frac('5 · q · L⁴', '384 · E·I'), ' · 1000'],
        substituted: ['f = ', frac(`5 · ${qq} · ${LL}⁴`, `384 · ${num(EI)}`), ' · 1000'],
        value: v.f,
        unit: 'мм',
        digits: 2,
        outputKey: 'f',
      },
    ];
  },
  notes: ['Только статика и прогиб. Проверка прочности и допустимого прогиба по нормам здесь не делается.'],
  // q = 10 кН/м, L = 6 м: R = 30 кН, M = 10·36/8 = 45 кН·м;
  // E·I = 200 000 · 10 000 · 10⁻⁵ = 20 000 кН·м², f = 5·10·1296/(384·20 000) м = 8,4375 мм
  example: {
    input: { q: '10', L: '6', E: '200000', I: '10000' },
    expected: { R: 30, V: 30, M: 45, f: 8.4375 },
  },
};
