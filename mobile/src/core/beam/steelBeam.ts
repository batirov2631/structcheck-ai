/**
 * Предварительная проверка стальной балки по СП РК EN 1993-1-1:2005/2011.
 * Первая версия: прокатный двутавр, шарнирная балка, равномерная нагрузка по всему пролёту.
 * Проверки: класс сечения, изгиб, срез (с местной устойчивостью стенки), изгиб с учётом среза, прогиб.
 * Потеря устойчивости плоской формы изгиба НЕ проверяется — считаем, что балка раскреплена
 * от бокового выпучивания (пометка в результате).
 *
 * Все значения норм (γM0, E, fy, пределы c/t, η) и номера пунктов — в data/norms/steel-en1993-1-1.json.
 * Единицы внутри: Н, мм, Н/мм². На входе нагрузка в кН/м и пролёт в м.
 */

import norms from '../../data/norms/steel-en1993-1-1.json';
import { calcSimplySupportedUdl } from './simplySupportedUdl';

export type SteelGrade = keyof typeof norms.fy.grades;
export const STEEL_GRADES = Object.keys(norms.fy.grades) as SteelGrade[];

/** Характеристики прокатного двутавра (из сортамента; пока вводит пользователь). */
export interface SteelSection {
  h_mm: number;
  b_mm: number;
  /** Толщина стенки. */
  tw_mm: number;
  /** Толщина полки. */
  tf_mm: number;
  /** Радиус скругления между полкой и стенкой. */
  r_mm: number;
  A_mm2: number;
  /** Момент инерции относительно оси y (сильной). */
  Iy_mm4: number;
  /** Пластический момент сопротивления. */
  Wpl_y_mm3: number;
  /** Упругий момент сопротивления (для класса 3). */
  Wel_y_mm3: number;
}

export interface SteelBeamInput {
  span_m: number;
  /** Расчётная нагрузка (для прочности), кН/м. */
  qEd_kN_per_m: number;
  /** Нагрузка для прогиба (эксплуатационная), кН/м. */
  qSls_kN_per_m: number;
  grade: SteelGrade;
  section: SteelSection;
  /** Предельный прогиб L/n: n вводит пользователь; null — прогиб не проверяем (только считаем). */
  deflectionLimitN: number | null;
}

export type SectionClass = 1 | 2 | 3 | 4;

export interface CalcStep {
  title: string;
  /** Формула и подстановка. */
  text: string;
  /** «СП РК EN 1993-1-1:2005/2011, п. 6.2.5, стр. 51». */
  ref: string;
}

export interface CheckResult {
  /** Действующее усилие (кН·м, кН) или прогиб (мм). */
  value: number;
  resistance: number;
  utilization: number;
  ok: boolean;
}

/**
 * Изгиб. resistance/utilization/ok = null, если момент не определяется: VEd > Vpl,Rd —
 * сечение не проходит по срезу, 6.2.8 не применяем (notDetermined).
 */
export interface BendingCheck {
  value: number;
  resistance: number | null;
  utilization: number | null;
  ok: boolean | null;
  reducedByShear: boolean;
  notDetermined: boolean;
}

export interface SteelBeamResult {
  /** ok — все проверки прошли; fail — какая-то не прошла; unsupported — эта версия не может проверить (причины в reasons). */
  verdict: 'ok' | 'fail' | 'unsupported';
  reasons: string[];
  fy: number | null;
  sectionClass: SectionClass | null;
  MEd_kNm: number;
  VEd_kN: number;
  bending: BendingCheck;
  shear: CheckResult;
  deflection: { value: number; limit: number | null; utilization: number | null; ok: boolean | null };
  steps: CalcStep[];
  notes: string[];
}

// ---------- ссылки на нормы ----------

type DocKey = keyof typeof norms.documents;

function ref(item: { doc: string; clause: string; page: string }): string {
  const d = norms.documents[item.doc as DocKey];
  return `${d.number}, п. ${item.clause}, стр. ${item.page}`;
}

const STATICS_REF = 'Статика: шарнирная балка, равномерная нагрузка по всему пролёту';

/** Число по-русски: 412,8. */
function f(n: number, digits = 1): string {
  return n.toFixed(digits).replace('.', ',');
}

// ---------- отдельные формулы (их проверяют тесты по примерам НТП) ----------

/** fy по Таблице 3.1 (EN 10025-2) по наибольшей толщине; толще 80 мм — данных нет (null). */
export function fyFor(grade: SteelGrade, t_mm: number): number | null {
  const g = norms.fy.grades[grade];
  if (t_mm <= 40) return g.tUpTo40;
  if (t_mm <= 80) return g.t40to80;
  return null;
}

/** ε = √(235/fy), Таблица 5.2. */
export function epsilon(fy: number): number {
  return Math.sqrt(235 / fy);
}

type ClassGeom = Pick<SteelSection, 'h_mm' | 'b_mm' | 'tw_mm' | 'tf_mm' | 'r_mm'>;

/**
 * Класс сечения (5.5.2, Таблица 5.2). Изгиб относительно сильной оси:
 * стенка — внутренняя часть при изгибе, c = h − 2tf − 2r; полка — свес при сжатии, c = (b − tw − 2r)/2.
 * Сечение — по наименее благоприятной части (5.5.2(6)).
 */
export function classifySection(s: ClassGeom, eps: number) {
  const web = norms.classLimits.webBending;
  const fl = norms.classLimits.flangeOutstandCompression;

  const webCt = (s.h_mm - 2 * s.tf_mm - 2 * s.r_mm) / s.tw_mm;
  // В официальной таблице у стенки нет строки класса 2 — только 1 и 3 (решение автора).
  const webCls: SectionClass = webCt <= web.class1 * eps ? 1 : webCt <= web.class3 * eps ? 3 : 4;

  const flCt = (s.b_mm - s.tw_mm - 2 * s.r_mm) / 2 / s.tf_mm;
  const flCls: SectionClass =
    flCt <= fl.class1 * eps ? 1 : flCt <= fl.class2 * eps ? 2 : flCt <= fl.class3 * eps ? 3 : 4;

  return {
    web: { ct: webCt, cls: webCls },
    flange: { ct: flCt, cls: flCls },
    cls: Math.max(webCls, flCls) as SectionClass,
  };
}

/** Mc,Rd (6.13)–(6.14), Н·мм: классы 1–2 — Wpl·fy/γM0, класс 3 — Wel,min·fy/γM0. */
export function bendingResistance(cls: SectionClass, s: Pick<SteelSection, 'Wpl_y_mm3' | 'Wel_y_mm3'>, fy: number, gM0: number): number {
  if (cls === 4) throw new Error('Класс 4 в этой версии не поддерживается.');
  return ((cls <= 2 ? s.Wpl_y_mm3 : s.Wel_y_mm3) * fy) / gM0;
}

/** Площадь сдвига прокатного двутавра, 6.2.6(3)а: A − 2b·tf + (tw + 2r)·tf, но не менее η·hw·tw. */
export function shearArea(s: Pick<SteelSection, 'A_mm2' | 'b_mm' | 'tf_mm' | 'tw_mm' | 'r_mm' | 'h_mm'>, eta: number) {
  const hw = s.h_mm - 2 * s.tf_mm;
  const byFormula = s.A_mm2 - 2 * s.b_mm * s.tf_mm + (s.tw_mm + 2 * s.r_mm) * s.tf_mm;
  const minimum = eta * hw * s.tw_mm;
  return { Av_mm2: Math.max(byFormula, minimum), byFormula, minimum, hw_mm: hw };
}

/** Vpl,Rd = Av·(fy/√3)/γM0 (6.18), Н. */
export function plasticShearResistance(Av_mm2: number, fy: number, gM0: number): number {
  return (Av_mm2 * (fy / Math.sqrt(3))) / gM0;
}

/** 6.2.6(6): если hw/tw > 72ε/η, нужна проверка местной устойчивости стенки по EN 1993-1-5. */
export function shearBucklingCheck(s: Pick<SteelSection, 'h_mm' | 'tf_mm' | 'tw_mm'>, eps: number, eta: number) {
  const ratio = (s.h_mm - 2 * s.tf_mm) / s.tw_mm;
  const limit = (72 * eps) / eta;
  return { ratio, limit, needed: ratio > limit };
}

export type ReducedBending =
  | { state: 'full'; rho: 0; M_Nmm: number }
  | { state: 'reduced'; rho: number; M_Nmm: number }
  /** VEd > Vpl,Rd: сечение не проходит по срезу, изгиб с учётом среза не определяется. */
  | { state: 'notDetermined'; rho: null; M_Nmm: null };

/**
 * Изгиб с учётом среза, 6.2.8: при VEd ≤ 0,5·Vpl,Rd — без снижения (2);
 * при 0,5·Vpl,Rd < VEd ≤ Vpl,Rd — ρ = (2VEd/Vpl,Rd − 1)² (тогда 0 < ρ ≤ 1) и
 * классы 1–2: My,V,Rd = (Wpl,y − ρ·Aw²/(4tw))·fy/γM0, но ≤ Mc,Rd (6.30), Aw = hw·tw;
 * класс 3: по сниженному пределу текучести (1 − ρ)·fy (6.29).
 * При VEd > Vpl,Rd ρ стало бы больше 1, а момент — отрицательным: такое сечение не проходит по срезу,
 * изгиб с учётом среза не определяется. Результат всегда в пределах 0 ≤ M ≤ Mc,Rd.
 */
export function reducedBendingResistance(
  cls: SectionClass,
  s: SteelSection,
  fy: number,
  gM0: number,
  VEd_N: number,
  Vpl_N: number,
): ReducedBending {
  const Mc = bendingResistance(cls, s, fy, gM0);
  if (VEd_N <= 0.5 * Vpl_N) return { state: 'full', rho: 0, M_Nmm: Mc };
  if (VEd_N > Vpl_N) return { state: 'notDetermined', rho: null, M_Nmm: null };
  const rho = (2 * VEd_N / Vpl_N - 1) ** 2;
  const Aw = (s.h_mm - 2 * s.tf_mm) * s.tw_mm;
  const M =
    cls === 3 ? (s.Wel_y_mm3 * (1 - rho) * fy) / gM0 : ((s.Wpl_y_mm3 - (rho * Aw * Aw) / (4 * s.tw_mm)) * fy) / gM0;
  return { state: 'reduced', rho, M_Nmm: Math.min(Math.max(M, 0), Mc) };
}

// ---------- проверка целиком ----------

function positive(value: number, name: string) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} должно быть числом больше 0, получено: ${value}`);
}

function validate(i: SteelBeamInput) {
  positive(i.span_m, 'Пролёт L');
  if (!Number.isFinite(i.qEd_kN_per_m) || i.qEd_kN_per_m < 0) throw new Error('Расчётная нагрузка qEd не может быть отрицательной.');
  if (!Number.isFinite(i.qSls_kN_per_m) || i.qSls_kN_per_m < 0) throw new Error('Нагрузка для прогиба не может быть отрицательной.');
  if (!(i.grade in norms.fy.grades)) throw new Error(`Нет данных для стали ${i.grade}.`);
  const s = i.section;
  positive(s.h_mm, 'Высота h');
  positive(s.b_mm, 'Ширина b');
  positive(s.tw_mm, 'Толщина стенки tw');
  positive(s.tf_mm, 'Толщина полки tf');
  if (!Number.isFinite(s.r_mm) || s.r_mm < 0) throw new Error('Радиус r не может быть отрицательным.');
  positive(s.A_mm2, 'Площадь A');
  positive(s.Iy_mm4, 'Момент инерции Iy');
  positive(s.Wpl_y_mm3, 'Момент сопротивления Wpl,y');
  positive(s.Wel_y_mm3, 'Момент сопротивления Wel,y');
  if (s.tw_mm >= s.b_mm) throw new Error('Толщина стенки tw должна быть меньше ширины полки b.');
  if (2 * s.tf_mm >= s.h_mm) throw new Error('Две толщины полки 2·tf должны быть меньше высоты h.');
  if (s.h_mm - 2 * s.tf_mm - 2 * s.r_mm <= 0) throw new Error('Размеры сечения несовместимы: h − 2tf − 2r ≤ 0.');
  if (i.deflectionLimitN !== null) positive(i.deflectionLimitN, 'Предельный прогиб L/n: n');
}

export function checkSteelBeam(input: SteelBeamInput): SteelBeamResult {
  validate(input);
  const { section: s, span_m: L } = input;
  const v = norms.values;
  const gM0 = v.gammaM0.value;
  const eta = v.eta.value;
  const E = v.E_MPa.value;
  const steps: CalcStep[] = [];
  const reasons: string[] = [];
  const notes = [
    'Балка раскреплена от бокового выпучивания: потеря устойчивости плоской формы изгиба не проверяется.',
    `γM0 = ${f(gM0, 2)} — рекомендуемое значение (${ref(v.gammaM0)}); ${norms.documents.ntp.number} в примерах тоже принимает γM0 = 1,0 (ссылка на НП.2.13). Национальное приложение к СП РК EN 1993-1-1 не получено.`,
    'Предварительный расчёт, не заменяет проверку инженером.',
  ];

  // 1. Усилия и прогиб (статика).
  const st = calcSimplySupportedUdl({ q_kN_per_m: input.qEd_kN_per_m, L_m: L, E_MPa: E, I_cm4: s.Iy_mm4 / 1e4 });
  const MEd = st.M_max_kNm;
  const VEd = st.V_max_kN;
  steps.push({
    title: 'Усилия',
    text: `MEd = q·L²/8 = ${f(input.qEd_kN_per_m)}·${f(L, 2)}²/8 = ${f(MEd)} кН·м; VEd = q·L/2 = ${f(VEd)} кН`,
    ref: STATICS_REF,
  });

  const empty: CheckResult = { value: 0, resistance: 0, utilization: 0, ok: false };
  const fail = (why: string): SteelBeamResult => ({
    verdict: 'unsupported',
    reasons: [...reasons, why],
    fy,
    sectionClass: null,
    MEd_kNm: MEd,
    VEd_kN: VEd,
    bending: { value: MEd, resistance: null, utilization: null, ok: null, reducedByShear: false, notDetermined: false },
    shear: empty,
    deflection: { value: 0, limit: null, utilization: null, ok: null },
    steps,
    notes,
  });

  // 2. Сталь: fy по наибольшей толщине.
  const t = Math.max(s.tf_mm, s.tw_mm);
  const fy = fyFor(input.grade, t);
  if (fy === null) return fail(`Толщина ${f(t)} мм больше 80 мм — в Таблице 3.1 нет fy для такой толщины.`);
  steps.push({
    title: 'Сталь',
    text: `${input.grade}, t = ${f(t)} мм → fy = ${fy} Н/мм²; E = ${E} Н/мм²`,
    ref: `${ref(norms.fy)}; ${ref(v.E_MPa)}`,
  });

  // 3. Класс сечения.
  const eps = epsilon(fy);
  const c = classifySection(s, eps);
  const wl = norms.classLimits.webBending;
  const fl = norms.classLimits.flangeOutstandCompression;
  steps.push({
    title: 'Класс сечения',
    text:
      `ε = √(235/${fy}) = ${f(eps, 3)}. Стенка: c/t = (h − 2tf − 2r)/tw = ${f(c.web.ct, 2)}; ` +
      `72ε = ${f(wl.class1 * eps, 2)}, 124ε = ${f(wl.class3 * eps, 2)} → класс ${c.web.cls}. ` +
      `Полка: c/t = (b − tw − 2r)/2/tf = ${f(c.flange.ct, 2)}; 9ε = ${f(fl.class1 * eps, 2)}, 10ε = ${f(fl.class2 * eps, 2)}, ` +
      `14ε = ${f(fl.class3 * eps, 2)} → класс ${c.flange.cls}. Сечение — класс ${c.cls}.`,
    ref: `${ref(norms.clauses.classification)}; ${ref(wl)}; ${ref(fl)}`,
  });
  if (c.web.cls === 3) notes.push(wl.note);
  if (c.cls === 4) return { ...fail('Сечение класса 4 — нужен расчёт эффективного сечения по EN 1993-1-5, в этой версии его нет.'), sectionClass: 4 };

  // 4. Срез.
  const av = shearArea(s, eta);
  const Vpl = plasticShearResistance(av.Av_mm2, fy, gM0);
  const shear: CheckResult = { value: VEd, resistance: Vpl / 1e3, utilization: Math.max(0, (VEd * 1e3) / Vpl), ok: VEd * 1e3 <= Vpl };
  steps.push({
    title: 'Срез',
    text:
      `Av = A − 2b·tf + (tw + 2r)·tf = ${f(av.byFormula)} мм², не менее η·hw·tw = ${f(eta, 1)}·${f(av.hw_mm)}·${f(s.tw_mm)} = ${f(av.minimum)} мм² → Av = ${f(av.Av_mm2)} мм². ` +
      `Vpl,Rd = Av·(fy/√3)/γM0 = ${f(Vpl / 1e3)} кН. VEd/Vpl,Rd = ${f(VEd)}/${f(Vpl / 1e3)} = ${f(shear.utilization, 2)} ${shear.ok ? '≤' : '>'} 1,0`,
    ref: `${ref(norms.clauses.shear)}; ${ref(v.eta)}`,
  });

  const sb = shearBucklingCheck(s, eps, eta);
  steps.push({
    title: 'Местная устойчивость стенки при сдвиге',
    text: `hw/tw = ${f(sb.ratio, 2)} ${sb.needed ? '>' : '≤'} 72ε/η = ${f(sb.limit, 2)} → ${sb.needed ? 'нужна проверка по EN 1993-1-5' : 'проверка не требуется'}`,
    ref: ref(norms.clauses.shearBuckling),
  });
  if (sb.needed) reasons.push('Стенка гибкая (hw/tw > 72ε/η): нужна проверка устойчивости при сдвиге по EN 1993-1-5, в этой версии её нет.');

  // 5. Изгиб (с учётом среза, в запас: Mmax и Vmax считаем в одном сечении).
  const Mc = bendingResistance(c.cls, s, fy, gM0);
  const red = reducedBendingResistance(c.cls, s, fy, gM0, VEd * 1e3, Vpl);
  const W = c.cls <= 2 ? `Wpl,y = ${f(s.Wpl_y_mm3, 0)}` : `Wel,y = ${f(s.Wel_y_mm3, 0)}`;
  const bending: BendingCheck =
    red.state === 'notDetermined'
      ? { value: MEd, resistance: null, utilization: null, ok: null, reducedByShear: false, notDetermined: true }
      : {
          value: MEd,
          resistance: red.M_Nmm / 1e6,
          // Проценты не бывают отрицательными; M,Rd = 0 — несущей способности нет, использование бесконечное.
          utilization: red.M_Nmm > 0 ? Math.max(0, (MEd * 1e6) / red.M_Nmm) : Number.POSITIVE_INFINITY,
          ok: MEd * 1e6 <= red.M_Nmm,
          reducedByShear: red.state === 'reduced',
          notDetermined: false,
        };
  steps.push({
    title: 'Изгиб',
    text: `Mc,Rd = ${W} мм³ · ${fy} / ${f(gM0, 2)} = ${f(Mc / 1e6)} кН·м`,
    ref: ref(norms.clauses.bending),
  });
  steps.push({
    title: 'Изгиб с учётом среза',
    text:
      red.state === 'notDetermined'
        ? `VEd = ${f(VEd)} > Vpl,Rd = ${f(Vpl / 1e3)} кН → изгиб с учётом среза не определяется: сечение не проходит по срезу ` +
          `(п. 6.2.8 применяем при 0,5·Vpl,Rd < VEd ≤ Vpl,Rd).`
        : red.state === 'reduced'
          ? `0,5·Vpl,Rd = ${f(Vpl / 2e3)} < VEd = ${f(VEd)} ≤ Vpl,Rd = ${f(Vpl / 1e3)} кН → ρ = (2VEd/Vpl,Rd − 1)² = ${f(red.rho, 3)}; ` +
            `M,Rd = ${f(red.M_Nmm / 1e6)} кН·м (в запас: Mmax и Vmax в одном сечении). MEd/M,Rd = ${f(bending.utilization ?? 0, 2)} ${bending.ok ? '≤' : '>'} 1,0`
          : `VEd = ${f(VEd)} ≤ 0,5·Vpl,Rd = ${f(Vpl / 2e3)} кН → влиянием среза пренебрегаем. ` +
            `MEd/Mc,Rd = ${f(MEd)}/${f(red.M_Nmm / 1e6)} = ${f(bending.utilization ?? 0, 2)} ${bending.ok ? '≤' : '>'} 1,0`,
    ref: `${ref(norms.clauses.bendingShear)}; ${ref(norms.clauses.bending)}`,
  });

  // 6. Прогиб от эксплуатационной нагрузки.
  const w = calcSimplySupportedUdl({ q_kN_per_m: input.qSls_kN_per_m, L_m: L, E_MPa: E, I_cm4: s.Iy_mm4 / 1e4 }).f_mid_mm;
  const n = input.deflectionLimitN;
  const limit = n === null ? null : (L * 1000) / n;
  const deflection = {
    value: w,
    limit,
    utilization: limit === null ? null : w / limit,
    ok: limit === null ? null : w <= limit,
  };
  steps.push({
    title: 'Прогиб',
    text:
      `w = 5·q·L⁴/(384·E·Iy) = 5·${f(input.qSls_kN_per_m)}·${f(L * 1000, 0)}⁴/(384·${E}·${f(s.Iy_mm4, 0)}) = ${f(w, 2)} мм` +
      (limit === null ? '. Предельный прогиб не задан — не проверяется.' : `; предел L/${n} = ${f(limit, 2)} мм → ${deflection.ok ? 'проходит' : 'не проходит'}`),
    ref: `${ref(norms.clauses.deflectionFormula)}; ${ref(norms.clauses.deflectionLimit)}`,
  });
  if (limit !== null) notes.push(`Предельный прогиб L/${n} задан пользователем: в документах (СП РК EN 1993-1-1 п. 7.2.1, НП.2.21) числа нет.`);

  const allOk = shear.ok && bending.ok === true && deflection.ok !== false;
  return {
    verdict: reasons.length > 0 ? 'unsupported' : allOk ? 'ok' : 'fail',
    reasons,
    fy,
    sectionClass: c.cls,
    MEd_kNm: MEd,
    VEd_kN: VEd,
    bending,
    shear,
    deflection,
    steps,
    notes,
  };
}
