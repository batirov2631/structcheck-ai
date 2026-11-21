/**
 * Однопролётная шарнирно опёртая балка под равномерно распределённой нагрузкой.
 *
 * Здесь только статика (формулы строительной механики), без проверок по нормам.
 * Значения из норм (E стали, коэффициенты надёжности) в этот файл не вписываются:
 * всё, что зависит от норм, приходит во входных данных.
 *
 * Единицы измерения указаны в названии каждого поля.
 */

/** Исходные данные. */
export interface SimplySupportedUdlInput {
  /** Равномерно распределённая нагрузка, кН/м. Не меньше 0. */
  q_kN_per_m: number;
  /** Пролёт (расстояние между опорами), м. Больше 0. */
  L_m: number;
  /** Модуль упругости материала, МПа (= Н/мм²). Больше 0. */
  E_MPa: number;
  /** Момент инерции сечения относительно оси изгиба, см⁴. Больше 0. */
  I_cm4: number;
}

/** Результат расчёта. */
export interface SimplySupportedUdlResult {
  /** Реакция левой опоры, кН. */
  R_A_kN: number;
  /** Реакция правой опоры, кН. */
  R_B_kN: number;
  /** Максимальная поперечная сила (у опор), кН. */
  V_max_kN: number;
  /** Максимальный изгибающий момент (в середине пролёта), кН·м. */
  M_max_kNm: number;
  /** Прогиб в середине пролёта, мм. */
  f_mid_mm: number;
}

/** 1 МПа = 1000 кН/м². */
const KN_PER_M2_IN_MPA = 1000;
/** 1 см⁴ = (0,01 м)⁴ = 10⁻⁸ м⁴. */
const M4_IN_CM4 = 1e-8;
/** 1 м = 1000 мм. */
const MM_IN_M = 1000;

function requireFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new Error(`${name} должен быть числом, получено: ${value}`);
  }
}

function validate(input: SimplySupportedUdlInput): void {
  const { q_kN_per_m, L_m, E_MPa, I_cm4 } = input;

  requireFinite(L_m, 'Пролёт L');
  if (L_m <= 0) throw new Error(`Пролёт L должен быть больше 0 м, получено: ${L_m}`);

  requireFinite(q_kN_per_m, 'Нагрузка q');
  if (q_kN_per_m < 0) {
    throw new Error(`Нагрузка q не может быть отрицательной, получено: ${q_kN_per_m} кН/м`);
  }

  requireFinite(E_MPa, 'Модуль упругости E');
  if (E_MPa <= 0) throw new Error(`Модуль упругости E должен быть больше 0 МПа, получено: ${E_MPa}`);

  requireFinite(I_cm4, 'Момент инерции I');
  if (I_cm4 <= 0) throw new Error(`Момент инерции I должен быть больше 0 см⁴, получено: ${I_cm4}`);
}

export function calcSimplySupportedUdl(input: SimplySupportedUdlInput): SimplySupportedUdlResult {
  validate(input);
  const { q_kN_per_m: q, L_m: L, E_MPa, I_cm4 } = input;

  // Реакции опор: нагрузка qL делится поровну между двумя опорами.
  const R_kN = (q * L) / 2;

  // Поперечная сила максимальна у опор и равна реакции.
  const V_max_kN = R_kN;

  // Изгибающий момент максимален в середине пролёта: M = qL²/8.
  const M_max_kNm = (q * L * L) / 8;

  // Прогиб в середине: f = 5qL⁴ / (384·E·I). Считаем в кН и м, потом переводим в мм.
  const EI_kNm2 = E_MPa * KN_PER_M2_IN_MPA * (I_cm4 * M4_IN_CM4);
  const f_mid_m = (5 * q * L ** 4) / (384 * EI_kNm2);

  return {
    R_A_kN: R_kN,
    R_B_kN: R_kN,
    V_max_kN,
    M_max_kNm,
    f_mid_mm: f_mid_m * MM_IN_M,
  };
}
