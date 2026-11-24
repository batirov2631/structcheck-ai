import { describe, expect, it } from 'vitest';

import { calcSimplySupportedUdl } from './simplySupportedUdl';
import {
  bendingResistance,
  checkSteelBeam,
  classifySection,
  epsilon,
  fyFor,
  plasticShearResistance,
  reducedBendingResistance,
  shearArea,
  shearBucklingCheck,
  type SteelBeamInput,
  type SteelSection,
} from './steelBeam';

/*
 * Проверка стальной балки по СП РК EN 1993-1-1:2005/2011.
 * Ожидаемые числа — из решённых примеров НТП РК 03-01-1.1-2011 (официальный, ЕГФНТД).
 * Номера страниц: по документу (в PDF).
 */

/** Пример 20 НТП, стр. 119–123 (PDF 125–129): прокатный 406×178×74 UB, S275. */
const UB_406: SteelSection = {
  h_mm: 412.8,
  b_mm: 179.5,
  tw_mm: 9.5,
  tf_mm: 16.0,
  r_mm: 10.2,
  A_mm2: 9450,
  Wpl_y_mm3: 1_501_000,
  // Iy и Wel,y в примере 20 не даны. Ниже — условные числа ТОЛЬКО для проверки хода расчёта,
  // не из сортамента и не из норм.
  Iy_mm4: 2.15e8,
  Wel_y_mm3: 1_320_000,
};

describe('материал и ε', () => {
  it('fy по Таблице 3.1 (EN 10025-2): до 40 мм и 40–80 мм; толще 80 мм — нет данных', () => {
    expect(fyFor('S275', 16)).toBe(275);
    expect(fyFor('S235', 40)).toBe(235);
    expect(fyFor('S355', 45)).toBe(335);
    expect(fyFor('S275', 81)).toBeNull();
  });

  it('ε = √(235/fy): 275 → 0,92; 355 → 0,81 (Таблица 5.2)', () => {
    expect(epsilon(275)).toBeCloseTo(0.9244, 4);
    expect(epsilon(355)).toBeCloseTo(0.8136, 4);
  });
});

describe('класс сечения — пример 3 НТП (стр. 67–68, PDF 73–74): IPE 270, S275', () => {
  it('стенка c/t = 219,6/6,6 = 33,3 ≤ 72ε → класс 1; полка (135 − 6,6 − 2·15)/2/10,2 = 4,82 ≤ 9ε → класс 1', () => {
    const c = classifySection({ h_mm: 270, b_mm: 135, tw_mm: 6.6, tf_mm: 10.2, r_mm: 15 }, epsilon(275));
    expect(c.web.ct).toBeCloseTo(33.27, 2);
    expect(c.web.cls).toBe(1);
    expect(c.flange.ct).toBeCloseTo(4.82, 2);
    expect(c.flange.cls).toBe(1);
    expect(c.cls).toBe(1);
  });

  it('стенка: строки класса 2 в официальной Таблице 5.2 нет → между 72ε и 124ε — класс 3', () => {
    // c = 270 − 2·10,2 − 2·15 = 219,6 мм; tw = 2,5 → c/t = 87,8: больше 72·0,924 = 66,6, меньше 124·0,924 = 114,6
    const c = classifySection({ h_mm: 270, b_mm: 135, tw_mm: 2.5, tf_mm: 10.2, r_mm: 15 }, epsilon(275));
    expect(c.web.cls).toBe(3);
    expect(c.cls).toBe(3);
  });

  it('полка: 9ε < c/t ≤ 10ε → класс 2; больше 14ε → класс 4', () => {
    const eps = epsilon(275); // 9ε = 8,32; 10ε = 9,24; 14ε = 12,94
    // c = (b − 6,6 − 30)/2; tf = 10 → c/t = 9,0 при b = 216,6
    expect(classifySection({ h_mm: 270, b_mm: 216.6, tw_mm: 6.6, tf_mm: 10, r_mm: 15 }, eps).flange.cls).toBe(2);
    // c/t = 13,0 при b = 296,6
    expect(classifySection({ h_mm: 270, b_mm: 296.6, tw_mm: 6.6, tf_mm: 10, r_mm: 15 }, eps).cls).toBe(4);
  });
});

describe('изгиб — пример 15 НТП (стр. 98–99, PDF 104–105): 533×210×92 UKB, S275', () => {
  it('Mc,Rd = Wpl·fy/γM0 = 2360·10³·275/1,0 = 649,0 кН·м; 539,5/649 = 0,83', () => {
    const M = bendingResistance(1, { Wpl_y_mm3: 2_360_000, Wel_y_mm3: 1 }, 275, 1.0) / 1e6;
    expect(M).toBeCloseTo(649.0, 1);
    expect(539.5 / M).toBeCloseTo(0.83, 2);
  });

  it('класс 3 — по Wel,min (6.14)', () => {
    expect(bendingResistance(3, { Wpl_y_mm3: 2_000_000, Wel_y_mm3: 1_000_000 }, 275, 1.0) / 1e6).toBeCloseTo(275, 6);
  });
});

describe('пример 20 НТП (стр. 119–123, PDF 125–129): изгиб, срез, M+V', () => {
  it('изгиб: Mc,Rd = 1501·10³·275 = 412,8 кН·м (в НТП округлено до 412); 367,5/412,8 = 0,89', () => {
    const M = bendingResistance(1, UB_406, 275, 1.0) / 1e6;
    expect(M).toBeCloseTo(412.8, 1);
    expect(367.5 / M).toBeCloseTo(0.89, 2);
  });

  it('площадь сдвига 6.2.6(3)а: A − 2b·tf + (tw + 2r)·tf = 4184 мм²', () => {
    /*
     * 9450 − 2·179,5·16 + (9,5 + 2·10,2)·16 = 9450 − 5744 + 478,4 = 4184,4.
     * Опечатка НТП: в подстановке написано (9,5 + 10,2), но ответ 4184 — именно с 2r.
     */
    expect(shearArea(UB_406, 1.0).Av_mm2).toBeCloseTo(4184.4, 1);
  });

  it('с η = 1,2, как в НТП, ответ НТП Vc,Rd = 689,2 кН воспроизводится', () => {
    /*
     * Опечатка НТП: «η·hw·tw = 1,2·380,8·9,5 = 3617,6» — на самом деле 4341,1 (3617,6 — это без η).
     * Поэтому «не менее η·hw·tw» даёт Av = 4341,1, и Vc,Rd = 4341,1·(275/√3)/1,0 = 689,2 кН — ответ НТП.
     * η = 1,2 НТП берёт из НП к EN 1993-1-5, которого у нас нет; в приложении η = 1,0.
     */
    const { Av_mm2 } = shearArea(UB_406, 1.2);
    expect(Av_mm2).toBeCloseTo(4341.1, 1);
    expect(plasticShearResistance(Av_mm2, 275, 1.0) / 1e3).toBeCloseTo(689.2, 1);
  });

  it('M+V (6.2.8, 6.30): VEd = 525 > 0,5·689,2 → ρ = 0,27, My,V,Rd = 386,8 кН·м', () => {
    const Vpl = plasticShearResistance(shearArea(UB_406, 1.2).Av_mm2, 275, 1.0);
    const r = reducedBendingResistance(1, UB_406, 275, 1.0, 525e3, Vpl);
    expect(r.state).toBe('reduced');
    expect(r.rho).toBeCloseTo(0.274, 3);
    expect(r.M_Nmm! / 1e6).toBeCloseTo(386.8, 1);
  });

  it('VEd ≤ 0,5·Vpl,Rd — влиянием среза пренебрегаем (6.2.8(2))', () => {
    const r = reducedBendingResistance(1, UB_406, 275, 1.0, 300e3, 689.2e3);
    expect(r.state).toBe('full');
    expect(r.M_Nmm! / 1e6).toBeCloseTo(412.8, 1);
  });

  it('VEd > Vpl,Rd — изгиб с учётом среза не определяется (раньше было ρ = 6,05 и M = −76 кН·м)', () => {
    // ρ = (2·1,73 − 1)² = 6,05 — случай со скриншота: VEd = 1,73·Vpl,Rd
    const r = reducedBendingResistance(1, UB_406, 275, 1.0, 1.73 * 664.37e3, 664.37e3);
    expect(r).toEqual({ state: 'notDetermined', rho: null, M_Nmm: null });
  });

  it('0,5·Vpl < VEd ≤ Vpl,Rd — снижение по 6.2.8, и всегда 0 ≤ M ≤ Mc,Rd (граница VEd = Vpl: ρ = 1)', () => {
    const Mc = bendingResistance(1, UB_406, 275, 1.0);
    for (const k of [0.51, 0.75, 0.99, 1.0]) {
      const r = reducedBendingResistance(1, UB_406, 275, 1.0, k * 664.37e3, 664.37e3);
      expect(r.state).toBe('reduced');
      expect(r.rho!).toBeGreaterThan(0);
      expect(r.rho!).toBeLessThanOrEqual(1);
      expect(r.M_Nmm!).toBeGreaterThanOrEqual(0);
      expect(r.M_Nmm!).toBeLessThanOrEqual(Mc);
    }
    // Класс 3: (1 − ρ)·fy при ρ = 1 даёт 0, а не отрицательное число.
    const c3 = reducedBendingResistance(3, UB_406, 275, 1.0, 664.37e3, 664.37e3);
    expect(c3.M_Nmm).toBe(0);
  });

  it('местная устойчивость стенки при сдвиге (6.22): hw/tw = 380,8/9,5 = 40,1 ≤ 72ε/η — не нужна', () => {
    const r = shearBucklingCheck(UB_406, epsilon(275), 1.0);
    expect(r.ratio).toBeCloseTo(40.08, 2);
    expect(r.limit).toBeCloseTo(66.56, 2);
    expect(r.needed).toBe(false);
  });
});

describe('прогиб — пример 28 НТП (стр. 185, PDF 191): IPE 400, L = 5 м, fk = 30 кН/м', () => {
  it('w = 5·30·5000⁴ / (384·210000·231,3·10⁶) ≈ 5,0 мм', () => {
    const r = calcSimplySupportedUdl({ q_kN_per_m: 30, L_m: 5, E_MPa: 210_000, I_cm4: 231.3e6 / 1e4 });
    expect(r.f_mid_mm).toBeCloseTo(5.03, 2);
  });
});

describe('checkSteelBeam — вся проверка шарнирной балки под равномерной нагрузкой', () => {
  const base: SteelBeamInput = {
    span_m: 6,
    qEd_kN_per_m: 60,
    qSls_kN_per_m: 40,
    grade: 'S275',
    section: UB_406,
    deflectionLimitN: 250,
  };

  it('проходит: MEd = 60·6²/8 = 270 кН·м; VEd = 180 кН; прогиб 14,95 мм ≤ 6000/250 = 24 мм', () => {
    const r = checkSteelBeam(base);
    expect(r.verdict).toBe('ok');
    expect(r.fy).toBe(275);
    expect(r.sectionClass).toBe(1);
    expect(r.MEd_kNm).toBeCloseTo(270, 6);
    expect(r.VEd_kN).toBeCloseTo(180, 6);
    expect(r.bending.utilization).toBeCloseTo(270 / 412.775, 3);
    // Av = 4184,4 при η = 1,0 → Vpl,Rd = 4184,4·275/√3 = 664,4 кН
    expect(r.shear.resistance).toBeCloseTo(664.4, 1);
    expect(r.shear.utilization).toBeCloseTo(180 / 664.37, 3);
    // 5·40·6000⁴ / (384·210000·2,15·10⁸) = 14,95 мм
    expect(r.deflection.value).toBeCloseTo(14.95, 2);
    expect(r.deflection.limit).toBeCloseTo(24, 6);
    expect(r.deflection.ok).toBe(true);
  });

  it('ход расчёта: у каждого шага — документ и пункт; есть пометки про НП и боковое выпучивание', () => {
    const r = checkSteelBeam(base);
    expect(r.steps.length).toBeGreaterThanOrEqual(6);
    for (const s of r.steps) expect(s.ref).toMatch(/^(СП РК EN 1993-1-1:2005\/2011|НТП РК 03-01-1\.1-2011|Статика)/);
    expect(r.steps.some((s) => s.ref.includes('п. 6.2.5'))).toBe(true);
    expect(r.steps.some((s) => s.ref.includes('п. 6.2.6'))).toBe(true);
    expect(r.notes.join(' ')).toMatch(/раскреплена от бокового выпучивания/);
    expect(r.notes.join(' ')).toMatch(/Национальное приложение/);
  });

  it('не проходит по изгибу: q = 100 → MEd = 450 > 412,8', () => {
    const r = checkSteelBeam({ ...base, qEd_kN_per_m: 100 });
    expect(r.verdict).toBe('fail');
    expect(r.bending.ok).toBe(false);
    expect(r.bending.utilization).toBeCloseTo(450 / 412.775, 3);
  });

  it('большая поперечная сила — изгиб с учётом среза (в запас: Mmax и Vmax в одном сечении)', () => {
    // L = 1,4 м, q = 800 → VEd = 560 > 0,5·664,4 → ρ = (2·560/664,37 − 1)² = 0,470; My,V,Rd ≈ 368,2 кН·м
    const r = checkSteelBeam({ ...base, span_m: 1.4, qEd_kN_per_m: 800 });
    expect(r.bending.reducedByShear).toBe(true);
    expect(r.bending.resistance).toBeCloseTo(368.2, 1);
    expect(r.shear.ok).toBe(true);
  });

  it('VEd > Vpl,Rd: срез не проходит, изгиб «не определяется», отрицательных чисел нет', () => {
    // L = 1,4 м, q = 1000 → VEd = 700 > Vpl,Rd = 664,4 кН
    const r = checkSteelBeam({ ...base, span_m: 1.4, qEd_kN_per_m: 1000 });
    expect(r.verdict).toBe('fail');
    expect(r.shear.ok).toBe(false);
    expect(r.bending).toMatchObject({ notDetermined: true, resistance: null, utilization: null, ok: null });
    expect(r.steps.find((s) => s.title === 'Изгиб с учётом среза')!.text).toMatch(/не определяется/);
    expect(r.steps.map((s) => s.text).join(' ')).not.toMatch(/−\d|-\d+,\d+ кН·м/);
  });

  it('предел прогиба не задан — прогиб считается, но не проверяется', () => {
    const r = checkSteelBeam({ ...base, deflectionLimitN: null });
    expect(r.deflection.limit).toBeNull();
    expect(r.deflection.ok).toBeNull();
    expect(r.verdict).toBe('ok');
  });

  it('класс 4 и толщина больше 80 мм — расчёт не поддерживается, честно об этом пишем', () => {
    const thinWeb = { ...UB_406, tw_mm: 2 }; // c/t = 360,4/2 = 180 > 124ε
    expect(checkSteelBeam({ ...base, section: thinWeb }).verdict).toBe('unsupported');
    expect(checkSteelBeam({ ...base, section: { ...UB_406, tf_mm: 90 } }).verdict).toBe('unsupported');
  });

  it('стенка гибкая (hw/tw > 72ε/η) — нужна проверка по EN 1993-1-5, её нет → «не поддерживается»', () => {
    // hw = 412,8 − 32 = 380,8; tw = 4 → 95,2 > 66,56; c/t стенки = 360,4/4 = 90,1 ≤ 124ε → класс 3
    const r = checkSteelBeam({ ...base, section: { ...UB_406, tw_mm: 4 } });
    expect(r.verdict).toBe('unsupported');
    expect(r.reasons.join(' ')).toMatch(/EN 1993-1-5/);
  });

  it('неверные данные — понятная ошибка', () => {
    expect(() => checkSteelBeam({ ...base, span_m: 0 })).toThrow(/Пролёт/);
    expect(() => checkSteelBeam({ ...base, section: { ...UB_406, Wel_y_mm3: -1 } })).toThrow(/Wel/);
    expect(() => checkSteelBeam({ ...base, section: { ...UB_406, tw_mm: 200 } })).toThrow(/tw/);
    expect(() => checkSteelBeam({ ...base, section: { ...UB_406, tf_mm: 210 } })).toThrow(/2·tf/);
  });
});
