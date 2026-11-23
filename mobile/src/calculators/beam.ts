/**
 * Балка: реакции, поперечная сила, момент, прогиб. Строительная механика (сопромат),
 * без проверок по нормам. Сам расчёт — в core/beam (проверен своими тестами).
 */

import { calcSimplySupportedUdl } from '../core/beam/simplySupportedUdl';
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
  notes: ['Только статика и прогиб. Проверка прочности и допустимого прогиба по нормам здесь не делается.'],
  // q = 10 кН/м, L = 6 м: R = 30 кН, M = 10·36/8 = 45 кН·м;
  // E·I = 200 000 · 10 000 · 10⁻⁵ = 20 000 кН·м², f = 5·10·1296/(384·20 000) м = 8,4375 мм
  example: {
    input: { q: '10', L: '6', E: '200000', I: '10000' },
    expected: { R: 30, V: 30, M: 45, f: 8.4375 },
  },
};
