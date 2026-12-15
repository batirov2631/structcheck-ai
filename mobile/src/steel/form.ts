/**
 * Форма «Стальная балка (СП РК EN 1993-1-1)»: поля, единицы, примеры из НТП, разбор ввода.
 * Характеристики сечения — в единицах сортамента (мм, см², см⁴, см³); ядро считает в мм.
 * Чистые функции — их проверяют тесты.
 */

import { parseNumber } from '../calculators/engine';
import { INERTIA_TO_CM4, LENGTH_TO_M, LINE_LOAD_TO_KN_PER_M, type PhotoUnit } from '../calculators/photo-units';
import type { NumberField } from '../calculators/types';
import { STEEL_GRADES, type SteelBeamInput, type SteelGrade } from '../core/beam/steelBeam';
import { applyToFields, type ExtractedField } from '../photo/apply';

const MM: PhotoUnit[] = [
  { unit: 'мм', factor: 1 },
  { unit: 'см', factor: 10 },
];
const CM2: PhotoUnit[] = [
  { unit: 'см²', factor: 1 },
  { unit: 'мм²', factor: 0.01 },
];
const CM3: PhotoUnit[] = [
  { unit: 'см³', factor: 1 },
  { unit: 'мм³', factor: 0.001 },
];

/** Строка сортамента: эти поля можно заполнить по фото. В таблицах единица обычно в шапке — берём единицу поля. */
export const SECTION_FIELDS: NumberField[] = [
  { kind: 'number', key: 'h', label: 'Высота h', unit: 'мм', photoUnits: MM, photoDefaultUnit: 'мм' },
  { kind: 'number', key: 'b', label: 'Ширина полки b', unit: 'мм', photoUnits: MM, photoDefaultUnit: 'мм' },
  { kind: 'number', key: 'tw', label: 'Толщина стенки tw (s)', unit: 'мм', photoUnits: MM, photoDefaultUnit: 'мм' },
  { kind: 'number', key: 'tf', label: 'Толщина полки tf (t)', unit: 'мм', photoUnits: MM, photoDefaultUnit: 'мм' },
  { kind: 'number', key: 'r', label: 'Радиус скругления r', unit: 'мм', range: 'nonNegative', photoUnits: MM, photoDefaultUnit: 'мм' },
  { kind: 'number', key: 'A', label: 'Площадь сечения A', unit: 'см²', photoUnits: CM2, photoDefaultUnit: 'см²' },
  { kind: 'number', key: 'Iy', label: 'Момент инерции Iy (Ix)', unit: 'см⁴', photoUnits: INERTIA_TO_CM4, photoDefaultUnit: 'см⁴' },
  { kind: 'number', key: 'Wpl', label: 'Пластический момент сопротивления Wpl,y', unit: 'см³', photoUnits: CM3, photoDefaultUnit: 'см³' },
  { kind: 'number', key: 'Wel', label: 'Упругий момент сопротивления Wel,y (Wx)', unit: 'см³', photoUnits: CM3, photoDefaultUnit: 'см³' },
];

export const BEAM_FIELDS: NumberField[] = [
  { kind: 'number', key: 'L', label: 'Пролёт L', unit: 'м', photoUnits: LENGTH_TO_M },
  {
    kind: 'number',
    key: 'qEd',
    label: 'Расчётная нагрузка qEd (для прочности)',
    unit: 'кН/м',
    range: 'nonNegative',
    hint: 'С коэффициентами надёжности по нагрузке; сочетания по СП РК EN 1990 приложение пока не считает',
    photoUnits: LINE_LOAD_TO_KN_PER_M,
  },
  {
    kind: 'number',
    key: 'qSls',
    label: 'Нагрузка для прогиба q (эксплуатационная)',
    unit: 'кН/м',
    range: 'nonNegative',
    hint: 'Нормативная (характеристическая) нагрузка',
    photoUnits: LINE_LOAD_TO_KN_PER_M,
  },
  {
    kind: 'number',
    key: 'n',
    label: 'Допустимый прогиб L/…',
    hint: 'Число n в L/n — по заданию или нормативу. Пусто — прогиб считается, но не проверяется',
  },
];

export const CALC_ID = 'steel-beam-section';
export const PHOTO_TITLE = 'строка таблицы сортамента прокатного двутавра (одна строка: h, b, s/tw, t/tf, r, A, I, W)';

// ---------- фото эскиза: пролёт, нагрузки, обозначение профиля, марка стали ----------

export const SKETCH_CALC_ID = 'steel-beam-sketch';
export const SKETCH_TITLE = 'Стальная балка: шарнирная, равномерная нагрузка (эскиз или условие задачи)';

/** Числа с эскиза (подписи — для Gemini: какая нагрузка куда). */
export const SKETCH_NUMBER_FIELDS: NumberField[] = BEAM_FIELDS.filter((f) => f.key !== 'n').map((f) =>
  f.key === 'qEd'
    ? { ...f, label: 'Расчётная нагрузка qEd (подписана как расчётная, qd, q_Ed)' }
    : f.key === 'qSls'
      ? { ...f, label: 'Нормативная нагрузка qk (подписана как нормативная, qn, q_k)' }
      : f,
);

/** Описание полей эскиза для сервера: 3 числа + 2 текста. */
export function sketchRequestFields() {
  return [
    ...SKETCH_NUMBER_FIELDS.map((f) => ({ key: f.key, label: f.label, units: f.photoUnits!.map((u) => u.unit) })),
    { key: 'designation', label: 'Обозначение профиля (например, 30Б1, IPE 300, I30)', units: [], kind: 'text' as const },
    { key: 'grade', label: 'Марка стали', units: [], kind: 'text' as const, options: [...STEEL_GRADES] },
  ];
}

export interface SketchApplied {
  form: SteelForm;
  /** Пометки у полей: числа и 'designation', 'grade'. */
  status: Record<string, 'filled' | 'unsure'>;
  filledCount: number;
}

/**
 * Распознанное с эскиза → форма. Числа — через перевод единиц (как в калькуляторах);
 * текст — если уверенность не низкая; марка стали — только из списка. Сечение не трогаем.
 */
export function applySketch(
  form: SteelForm,
  fields: Record<string, ExtractedField | undefined>,
): SketchApplied {
  const nums = applyToFields(SKETCH_NUMBER_FIELDS, fields);
  const status: Record<string, 'filled' | 'unsure'> = { ...nums.status };
  let next: SteelForm = { ...form, values: { ...form.values, ...nums.values } };

  const d = fields.designation;
  if (d?.text) {
    if (d.confidence === 'low') status.designation = 'unsure';
    else {
      next = { ...next, designation: d.text };
      status.designation = 'filled';
    }
  }
  const g = fields.grade;
  if (g?.text) {
    const grade = STEEL_GRADES.find((x) => x === g.text);
    if (!grade || g.confidence === 'low') status.grade = 'unsure';
    else {
      next = { ...next, grade };
      status.grade = 'filled';
    }
  }
  return { form: next, status, filledCount: Object.values(status).filter((s) => s === 'filled').length };
}

export interface SteelForm {
  /** «30Б1», «IPE 300». */
  designation: string;
  grade: SteelGrade;
  values: Record<string, string>;
}

export const EMPTY_FORM: SteelForm = { designation: '', grade: 'S275', values: {} };

export interface NtpExample {
  id: string;
  /** Для меню: «Пример 20 — изгиб и срез (406×178×74 UB)». */
  title: string;
  /** Откуда: документ, номер примера, страница. */
  source: string;
  form: SteelForm;
  /** Каких данных в примере нет — поля останутся пустыми. */
  missing: string;
}

/**
 * Данные решённых примеров НТП РК 03-01-1.1-2011 (официальный, ЕГФНТД). Только то, что в примере есть.
 * Ни в одном примере нет полного набора для нашей балки (равномерная нагрузка + все характеристики),
 * поэтому часть полей остаётся пустой — их вводит пользователь.
 */
export const NTP_EXAMPLES: NtpExample[] = [
  {
    id: 'ntp-20',
    title: 'Пример 20 — изгиб и срез, 406×178×74 UB',
    source: 'НТП РК 03-01-1.1-2011, пример 20, стр. 119–123',
    form: {
      designation: '406×178×74 UB',
      grade: 'S275',
      values: { h: '412,8', b: '179,5', tw: '9,5', tf: '16', r: '10,2', A: '94,5', Wpl: '1501' },
    },
    missing: 'В примере нет Iy, Wel,y и равномерной нагрузки (там сосредоточенная сила 1050 кН) — введите их.',
  },
  {
    id: 'ntp-28',
    title: 'Пример 28 — прогиб, IPE 400',
    source: 'НТП РК 03-01-1.1-2011, пример 28, стр. 185',
    form: { designation: 'IPE 400', grade: 'S275', values: { L: '5', qSls: '30', Iy: '23130' } },
    missing: 'В примере есть только пролёт, нагрузка 30 кН/м и I = 231,3·10⁶ мм⁴ — размеры сечения, A, W и qEd введите.',
  },
];

export type ParsedForm =
  | { ok: true; input: SteelBeamInput; designation: string }
  | { ok: false; errors: Record<string, string> };

const ALL_FIELDS = [...SECTION_FIELDS, ...BEAM_FIELDS];

export function parseSteelForm(form: SteelForm): ParsedForm {
  const errors: Record<string, string> = {};
  const nums: Record<string, number> = {};
  for (const f of ALL_FIELDS) {
    const raw = (form.values[f.key] ?? '').trim();
    if (raw === '') {
      if (f.key !== 'n') errors[f.key] = 'Заполните поле';
      continue;
    }
    const x = parseNumber(raw);
    if (!Number.isFinite(x)) errors[f.key] = 'Введите число';
    else if (f.range === 'nonNegative' ? x < 0 : x <= 0) errors[f.key] = f.range === 'nonNegative' ? 'Не может быть меньше 0' : 'Должно быть больше 0';
    else nums[f.key] = x;
  }
  if (!STEEL_GRADES.includes(form.grade)) errors.grade = 'Выберите сталь';
  // Геометрия двутавра: стенка тоньше ширины полки, две полки ниже высоты.
  if (nums.tw !== undefined && nums.b !== undefined && nums.tw >= nums.b) errors.tw = 'Толщина стенки tw должна быть меньше ширины b';
  if (nums.tf !== undefined && nums.h !== undefined && 2 * nums.tf >= nums.h) errors.tf = 'Должно быть 2·tf < h';
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    designation: form.designation.trim(),
    input: {
      span_m: nums.L,
      qEd_kN_per_m: nums.qEd,
      qSls_kN_per_m: nums.qSls,
      grade: form.grade,
      deflectionLimitN: nums.n ?? null,
      section: {
        h_mm: nums.h,
        b_mm: nums.b,
        tw_mm: nums.tw,
        tf_mm: nums.tf,
        r_mm: nums.r,
        A_mm2: nums.A * 100,
        Iy_mm4: nums.Iy * 1e4,
        Wpl_y_mm3: nums.Wpl * 1e3,
        Wel_y_mm3: nums.Wel * 1e3,
      },
    },
  };
}

/** Нагрузка больше этой — скорее всего, ошибка единиц (Н/м вместо кН/м и т. п.). */
export const LOAD_WARNING_KN_PER_M = 200;

/**
 * Предупреждения: расчёт возможен, но данные похожи на ошибку. Пользователь подтверждает,
 * и они же попадают в пометки результата и PDF.
 */
export function formWarnings(input: SteelBeamInput): string[] {
  const w: string[] = [];
  if (input.section.Wpl_y_mm3 < input.section.Wel_y_mm3) {
    w.push('Wpl,y меньше Wel,y — похоже, перепутаны Wpl и Wel (у двутавра Wpl,y больше Wel,y).');
  }
  if (input.qEd_kN_per_m > LOAD_WARNING_KN_PER_M) {
    w.push(`Расчётная нагрузка qEd больше ${LOAD_WARNING_KN_PER_M} кН/м — проверьте единицы.`);
  }
  if (input.qSls_kN_per_m > LOAD_WARNING_KN_PER_M) {
    w.push(`Нагрузка для прогиба больше ${LOAD_WARNING_KN_PER_M} кН/м — проверьте единицы.`);
  }
  return w;
}

/** Применить пример: поля примера заменяют введённое, остальные очищаются (чтобы не смешать с чужими числами). */
export interface DemoExample {
  id: string;
  /** Надпись на кнопке. */
  title: string;
  /** Мелкая подпись под надписью. */
  caption: string;
  form: SteelForm;
}

/** IPE 300, S235, L = 6 м — контрольный пример автора (данные автора, 2026-12-15). */
const DEMO_IPE300: SteelForm = {
  designation: 'IPE 300',
  grade: 'S235',
  values: {
    h: '300', b: '150', tw: '7,1', tf: '10,7', r: '15', A: '53,8', Iy: '8356', Wpl: '628', Wel: '557',
    L: '6', qEd: '30', qSls: '20', n: '250',
  },
};

/**
 * Примеры для показа (меню «Заполнить» на экране балки): пункт только заполняет поля, считает код по кнопке «Проверить».
 * Ожидаемые результаты (по расчёту, см. тесты): 1 — 91/26/80 проходит; 2 — 110/31/104 не проходит;
 * 3 — предупреждение «перепутаны Wpl и Wel», изгиб 103 %.
 */
export const DEMO_EXAMPLES: DemoExample[] = [
  { id: 'demo-pass', title: 'Пример 1 — проходит', caption: 'IPE 300, S235, L = 6 м, qEd = 30 кН/м', form: DEMO_IPE300 },
  {
    id: 'demo-fail',
    title: 'Пример 2 — не проходит',
    caption: 'та же балка, qEd = 36 кН/м',
    form: { ...DEMO_IPE300, values: { ...DEMO_IPE300.values, qEd: '36', qSls: '26' } },
  },
  {
    id: 'demo-swap',
    title: 'Пример 3 — ошибка ввода',
    caption: 'перепутаны Wpl,y и Wel,y',
    form: { ...DEMO_IPE300, values: { ...DEMO_IPE300.values, Wpl: '557', Wel: '628' } },
  },
];

/** Новая копия данных примера: дальше поля правятся вручную, пример не меняется. */
export function applyDemoExample(ex: DemoExample): SteelForm {
  return { designation: ex.form.designation, grade: ex.form.grade, values: { ...ex.form.values } };
}

export function applyExample(ex: NtpExample): SteelForm {
  return { designation: ex.form.designation, grade: ex.form.grade, values: { ...ex.form.values } };
}
