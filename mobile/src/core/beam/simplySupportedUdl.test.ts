import { describe, expect, it } from 'vitest';
import { calcSimplySupportedUdl } from './simplySupportedUdl';

/*
 * Формулы (строительная механика, шарнирная балка, нагрузка q по всему пролёту L):
 *   R_A = R_B = qL/2
 *   V_max     = qL/2
 *   M_max     = qL²/8
 *   f_mid     = 5qL⁴ / (384·E·I)
 *
 * Перевод единиц для прогиба:
 *   E [МПа]  → кН/м²:  1 МПа = 1000 кН/м²
 *   I [см⁴]  → м⁴:     1 см⁴ = (0,01 м)⁴ = 10⁻⁸ м⁴
 *   значит E·I [кН·м²] = E_MPa · 1000 · I_cm4 · 10⁻⁸ = E_MPa · I_cm4 · 10⁻⁵
 *   f [м] при q в кН/м и L в м; f [мм] = f [м] · 1000
 *
 * Числа E и I в тестах — просто удобные для проверки, а не значения из норм.
 */

describe('calcSimplySupportedUdl — шарнирная балка под равномерной нагрузкой', () => {
  it('пример 1: q = 10 кН/м, L = 6 м, E = 200 000 МПа, I = 10 000 см⁴', () => {
    /*
     * R_A = R_B = 10·6/2 = 30 кН
     * V_max     = 30 кН
     * M_max     = 10·6²/8 = 10·36/8 = 45 кН·м
     * E·I       = 200 000 · 10 000 · 10⁻⁵ = 20 000 кН·м²
     * f_mid     = 5·10·6⁴ / (384·20 000) = 5·10·1296 / 7 680 000
     *           = 64 800 / 7 680 000 = 0,0084375 м = 8,4375 мм
     */
    const r = calcSimplySupportedUdl({ q_kN_per_m: 10, L_m: 6, E_MPa: 200_000, I_cm4: 10_000 });

    expect(r.R_A_kN).toBeCloseTo(30, 9);
    expect(r.R_B_kN).toBeCloseTo(30, 9);
    expect(r.V_max_kN).toBeCloseTo(30, 9);
    expect(r.M_max_kNm).toBeCloseTo(45, 9);
    expect(r.f_mid_mm).toBeCloseTo(8.4375, 9);
  });

  it('пример 2: q = 12 кН/м, L = 5 м, E = 210 000 МПа, I = 5 000 см⁴', () => {
    /*
     * R_A = R_B = 12·5/2 = 30 кН
     * V_max     = 30 кН
     * M_max     = 12·5²/8 = 12·25/8 = 37,5 кН·м
     * E·I       = 210 000 · 5 000 · 10⁻⁵ = 10 500 кН·м²
     * f_mid     = 5·12·5⁴ / (384·10 500) = 5·12·625 / 4 032 000
     *           = 37 500 / 4 032 000 = 0,00930059... м ≈ 9,3006 мм
     */
    const r = calcSimplySupportedUdl({ q_kN_per_m: 12, L_m: 5, E_MPa: 210_000, I_cm4: 5_000 });

    expect(r.R_A_kN).toBeCloseTo(30, 9);
    expect(r.R_B_kN).toBeCloseTo(30, 9);
    expect(r.V_max_kN).toBeCloseTo(30, 9);
    expect(r.M_max_kNm).toBeCloseTo(37.5, 9);
    expect(r.f_mid_mm).toBeCloseTo(9.3006, 4);
  });

  it('перевод единиц: E·I = 1 кН·м², подобрано так, чтобы прогиб вышел ровно 1000 мм', () => {
    /*
     * E = 1000 МПа, I = 100 см⁴ → E·I = 1000 · 100 · 10⁻⁵ = 1 кН·м²
     * q = 76,8 кН/м, L = 1 м   → f = 5·76,8·1⁴ / (384·1) = 384/384 = 1 м = 1000 мм
     * Если перепутать см⁴ с м⁴ или МПа с кПа, ответ уйдёт в тысячи раз.
     */
    const r = calcSimplySupportedUdl({ q_kN_per_m: 76.8, L_m: 1, E_MPa: 1000, I_cm4: 100 });

    expect(r.f_mid_mm).toBeCloseTo(1000, 9);
  });

  it('q = 0: все усилия и прогиб равны нулю', () => {
    const r = calcSimplySupportedUdl({ q_kN_per_m: 0, L_m: 6, E_MPa: 200_000, I_cm4: 10_000 });

    expect(r).toEqual({ R_A_kN: 0, R_B_kN: 0, V_max_kN: 0, M_max_kNm: 0, f_mid_mm: 0 });
  });

  describe('неправильный ввод отклоняется', () => {
    const ok = { q_kN_per_m: 10, L_m: 6, E_MPa: 200_000, I_cm4: 10_000 };

    it.each([
      ['пролёт L = 0', { ...ok, L_m: 0 }, /Пролёт/],
      ['пролёт L < 0', { ...ok, L_m: -6 }, /Пролёт/],
      ['нагрузка q < 0', { ...ok, q_kN_per_m: -1 }, /Нагрузка/],
      ['модуль упругости E = 0', { ...ok, E_MPa: 0 }, /Модуль упругости/],
      ['момент инерции I = 0', { ...ok, I_cm4: 0 }, /Момент инерции/],
      ['не число (NaN)', { ...ok, L_m: Number.NaN }, /Пролёт/],
      ['бесконечность', { ...ok, q_kN_per_m: Number.POSITIVE_INFINITY }, /Нагрузка/],
    ])('%s', (_name, input, message) => {
      expect(() => calcSimplySupportedUdl(input)).toThrow(message);
    });
  });
});
