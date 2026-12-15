import { describe, expect, it } from 'vitest';

import { checkSteelBeam } from '../core/beam/steelBeam';
import { applyToFields, requestFieldsFor } from '../photo/apply';
import {
  applyDemoExample,
  applyExample,
  DEMO_EXAMPLES,
  applySketch,
  EMPTY_FORM,
  formWarnings,
  NTP_EXAMPLES,
  parseSteelForm,
  SECTION_FIELDS,
  sketchRequestFields,
  type SteelForm,
} from './form';
import { buildSteelReportHtml, steelReportFileName } from './report';
import { checkRows, percentOf } from './summary';

/** Пример 20 НТП + условные Iy, Wel,y и нагрузки (их в примере нет). */
const FULL: SteelForm = {
  designation: '406×178×74 UB',
  grade: 'S275',
  values: {
    h: '412,8', b: '179,5', tw: '9,5', tf: '16', r: '10,2', A: '94,5', Wpl: '1501',
    Iy: '21500', Wel: '1320', L: '6', qEd: '60', qSls: '40', n: '250',
  },
};

describe('форма: разбор ввода', () => {
  it('единицы сортамента → мм: A см² ×100, Iy см⁴ ×10⁴, W см³ ×10³; запятая — десятичная', () => {
    const p = parseSteelForm(FULL);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.input.section.A_mm2).toBeCloseTo(9450, 6);
    expect(p.input.section.Iy_mm4).toBeCloseTo(2.15e8, 0);
    expect(p.input.section.Wpl_y_mm3).toBeCloseTo(1_501_000, 3);
    expect(p.input.section.h_mm).toBeCloseTo(412.8, 6);
    expect(p.input.deflectionLimitN).toBe(250);
    expect(p.designation).toBe('406×178×74 UB');
  });

  it('допустимый прогиб пустой — не ошибка, а «не проверяем» (null); значения по умолчанию нет', () => {
    const p = parseSteelForm({ ...FULL, values: { ...FULL.values, n: '' } });
    expect(p.ok && p.input.deflectionLimitN).toBeNull();
  });

  it('пустые и неверные поля — ошибки у полей', () => {
    const p = parseSteelForm({ ...FULL, values: { ...FULL.values, h: '', tw: 'abc', qEd: '-1', r: '0' } });
    expect(p.ok).toBe(false);
    if (p.ok) return;
    expect(p.errors.h).toMatch(/Заполните/);
    expect(p.errors.tw).toMatch(/число/);
    expect(p.errors.qEd).toMatch(/меньше 0/);
    expect(p.errors.r).toBeUndefined(); // r = 0 допустим
  });

  it('геометрия: tw < b и 2·tf < h — иначе ошибка у поля', () => {
    const p = parseSteelForm({ ...FULL, values: { ...FULL.values, tw: '200', tf: '220' } });
    expect(!p.ok && p.errors.tw).toMatch(/меньше ширины b/);
    expect(!p.ok && p.errors.tf).toMatch(/2·tf < h/);
  });

  it('предупреждения: перепутаны Wpl и Wel; нагрузка больше 200 кН/м — «проверьте единицы»', () => {
    const swapped = parseSteelForm({ ...FULL, values: { ...FULL.values, Wpl: '1320', Wel: '1501' } });
    if (!swapped.ok) throw new Error();
    expect(formWarnings(swapped.input).join(' ')).toMatch(/перепутаны Wpl и Wel/);
    const heavy = parseSteelForm({ ...FULL, values: { ...FULL.values, qEd: '60000' } });
    if (!heavy.ok) throw new Error();
    expect(formWarnings(heavy.input).join(' ')).toMatch(/проверьте единицы/);
    const normal = parseSteelForm(FULL);
    if (!normal.ok) throw new Error();
    expect(formWarnings(normal.input)).toEqual([]);
  });
});

describe('«Пример из НТП»', () => {
  it('пример 20: числа ровно как в НТП (стр. 120): h 412,8; b 179,5; tw 9,5; tf 16,0; r 10,2; A 9450 мм²; Wpl 1501000 мм³', () => {
    const f = applyExample(NTP_EXAMPLES.find((e) => e.id === 'ntp-20')!);
    expect(f.grade).toBe('S275');
    expect(f.values).toEqual({ h: '412,8', b: '179,5', tw: '9,5', tf: '16', r: '10,2', A: '94,5', Wpl: '1501' });
  });

  it('пример 28: L = 5 м, fk = 30 кН/м, I = 231,3·10⁶ мм⁴ = 23130 см⁴ (стр. 185)', () => {
    const f = applyExample(NTP_EXAMPLES.find((e) => e.id === 'ntp-28')!);
    expect(f.values).toEqual({ L: '5', qSls: '30', Iy: '23130' });
  });

  it('ни один пример не подставляет «допустимый прогиб» и данные, которых в примере нет', () => {
    for (const ex of NTP_EXAMPLES) {
      expect(ex.form.values.n).toBeUndefined();
      const p = parseSteelForm(applyExample(ex));
      expect(p.ok).toBe(false); // чего нет в примере — пусто, пользователь вводит сам
    }
  });
});

describe('фото эскиза', () => {
  it('на сервер: пролёт, qEd, qk (числа) + обозначение и марка (текст, марка — из списка)', () => {
    const f = sketchRequestFields();
    expect(f.map((x) => x.key)).toEqual(['L', 'qEd', 'qSls', 'designation', 'grade']);
    expect(f.find((x) => x.key === 'grade')).toMatchObject({ kind: 'text', options: ['S235', 'S275', 'S355'] });
    expect(f.find((x) => x.key === 'qEd')!.label).toMatch(/расчётная/);
    expect(f.find((x) => x.key === 'qSls')!.label).toMatch(/нормативная/);
  });

  it('6000 мм → 6 м; обозначение и сталь подставляются; сечение не трогается', () => {
    const start: SteelForm = { ...FULL, designation: '', grade: 'S235' };
    const r = applySketch(start, {
      L: { value: 6000, unit: 'мм', confidence: 'high' },
      qEd: { value: 25, unit: 'кН/м', confidence: 'medium' },
      designation: { value: null, text: '30Б1', unit: null, confidence: 'high' },
      grade: { value: null, text: 'S355', unit: null, confidence: 'high' },
    });
    expect(r.form.values.L).toBe('6');
    expect(r.form.values.qEd).toBe('25');
    expect(r.form.values.h).toBe(FULL.values.h);
    expect(r.form.designation).toBe('30Б1');
    expect(r.form.grade).toBe('S355');
    expect(r.status).toEqual({ L: 'filled', qEd: 'filled', designation: 'filled', grade: 'filled' });
    expect(r.filledCount).toBe(4);
  });

  it('одна нагрузка без пометки (low) — поле пустое, «введите вручную»; неизвестная марка — не подставляется', () => {
    const r = applySketch(EMPTY_FORM, {
      qEd: { value: 20, unit: 'кН/м', confidence: 'low' },
      grade: { value: null, text: 'С345', unit: null, confidence: 'high' },
    });
    expect(r.form.values.qEd).toBeUndefined();
    expect(r.form.grade).toBe(EMPTY_FORM.grade);
    expect(r.status).toEqual({ qEd: 'unsure', grade: 'unsure' });
  });
});

describe('фото строки сортамента', () => {
  it('на сервер уходят 9 полей сечения (лимит сервера — 10)', () => {
    const fields = requestFieldsFor(SECTION_FIELDS);
    expect(fields.map((f) => f.key)).toEqual(['h', 'b', 'tw', 'tf', 'r', 'A', 'Iy', 'Wpl', 'Wel']);
    expect(fields.every((f) => f.label.length <= 60)).toBe(true);
  });

  it('число без единицы — в единице поля; мм⁴ → см⁴; низкая уверенность — «введите вручную»', () => {
    const r = applyToFields(SECTION_FIELDS, {
      h: { value: 300, unit: null, confidence: 'high' },
      Iy: { value: 83560000, unit: 'мм⁴', confidence: 'medium' },
      Wel: { value: 557, unit: 'см³', confidence: 'low' },
    });
    expect(r.values.h).toBe('300');
    expect(r.values.Iy).toBe('8356');
    expect(r.status).toEqual({ h: 'filled', Iy: 'filled', Wel: 'unsure' });
  });
});

describe('сводка и PDF', () => {
  const p = parseSteelForm(FULL);
  if (!p.ok) throw new Error('пример не разобрался');
  const result = checkSteelBeam(p.input);

  it('✅/❌ и проценты: изгиб 65 %, срез 27 %, прогиб 62 %', () => {
    const rows = checkRows(result);
    expect(rows.map((r) => [r.key, r.status, r.percent])).toEqual([
      ['bending', 'ok', 65],
      ['shear', 'ok', 27],
      ['deflection', 'ok', 62],
    ]);
  });

  it('VEd > Vpl,Rd: изгиб «не определяется — сечение не проходит по срезу», срез ❌, проценты не отрицательные', () => {
    const p3 = parseSteelForm({ ...FULL, values: { ...FULL.values, L: '1,4', qEd: '1000' } });
    if (!p3.ok) throw new Error();
    const rows = checkRows(checkSteelBeam(p3.input));
    expect(rows[0]).toMatchObject({ key: 'bending', status: 'none', percent: null });
    expect(rows[0].detail).toMatch(/не определяется — сечение не проходит по срезу/);
    expect(rows[1]).toMatchObject({ key: 'shear', status: 'fail' });
    for (const r of rows) if (r.percent !== null) expect(r.percent).toBeGreaterThanOrEqual(0);
  });

  it('процент: никогда не отрицательный', () => {
    expect(percentOf(-13.91)).toBe(0);
    expect(percentOf(0.654)).toBe(65);
    expect(percentOf(Number.POSITIVE_INFINITY)).toBe(999);
  });

  it('предел прогиба не задан — прогиб «не проверено», без процента', () => {
    const p2 = parseSteelForm({ ...FULL, values: { ...FULL.values, n: '' } });
    if (!p2.ok) throw new Error();
    const d = checkRows(checkSteelBeam(p2.input))[2];
    expect(d.status).toBe('none');
    expect(d.percent).toBeNull();
    expect(d.detail).toMatch(/не задан/);
  });

  it('PDF: проверки, ход расчёта с пунктами, пометки, предупреждение, отметка «по фото», экранирование', () => {
    const html = buildSteelReportHtml({
      form: { ...FULL, designation: '<IPE 300>' },
      input: p.input,
      result,
      fromPhoto: ['h'],
      date: new Date(2026, 10, 25, 14, 5),
      author: 'Иванов И. И.',
    });
    // Пункты — в колонке «Пункт СП РК EN 1993-1-1» (название документа — в шапке колонки и отчёта).
    expect(html).toContain('Пункт СП РК EN&nbsp;1993‑1‑1');
    expect(html).toContain('СП РК EN 1993-1-1:2005/2011');
    expect(html).toContain('п. 6.2.5, формулы (6.12)–(6.14)');
    expect(html).toContain('п. 6.2.6');
    expect(html).toContain('<td class="num">65</td>');
    expect(html).toContain('раскреплена от бокового выпучивания');
    expect(html).toContain('НТП РК 03-01-1.1-2011 в примерах тоже принимает γM0 = 1,0');
    expect(html).toContain('задан пользователем');
    expect(html).toContain('Предварительный расчёт, не заменяет проверку инженером.');
    expect(html).toContain('<span class="photo">(по фото)</span>');
    expect(html).toContain('&lt;IPE 300&gt;');
    expect(html).not.toContain('<IPE 300>');
  });

  it('PDF: «Объяснение ИИ» с пометкой и источниками — только если объяснение запрашивали', () => {
    const base = { form: FULL, input: p.input, result, fromPhoto: [], date: new Date(2026, 10, 25) };
    expect(buildSteelReportHtml(base)).not.toContain('Объяснение ИИ');
    const html = buildSteelReportHtml({
      ...base,
      explanation: {
        answer: 'Балка проходит <b>с запасом</b>: изгиб 65 % [СП РК EN 1993-1-1:2005/2011, п. 6.2.5].',
        disclaimer: 'Пересказ ИИ, расчёт выполнен по формулам.',
        sources: [{ label: 'СП РК EN 1993-1-1:2005/2011, п. 6.2.5', docId: 'sp', part: 'main', number: 'СП', title: 'Стальные конструкции', edition: null, page: null, text: '…' }],
      },
    });
    expect(html).toContain('<h2>Объяснение ИИ</h2>');
    expect(html).toContain('Пересказ ИИ, расчёт выполнен по формулам.');
    expect(html).toContain('Источники объяснения');
    expect(html).toContain('<li>СП РК EN 1993-1-1:2005/2011, п. 6.2.5 — Стальные конструкции</li>');
    expect(html).toContain('&lt;b&gt;с запасом&lt;/b&gt;');
    expect(html).toContain('Предварительный расчёт, не заменяет проверку инженером.');
  });

  it('имя файла без запрещённых символов', () => {
    expect(steelReportFileName('30Б1', new Date(2026, 10, 25))).toBe('Проверка — Балка 30Б1 25.11.2026.pdf');
    expect(steelReportFileName('', new Date(2026, 10, 25))).toBe('Проверка — Стальная балка 25.11.2026.pdf');
  });
});

/** Контрольный пример автора (2026-12-15): IPE 300, S235, L = 6 м → изгиб 91 %, срез 26 %, прогиб 80 %. */
const IPE300: SteelForm = {
  designation: 'IPE 300',
  grade: 'S235',
  values: {
    h: '300', b: '150', tw: '7,1', tf: '10,7', r: '15', A: '53,8', Iy: '8356', Wpl: '628', Wel: '557',
    L: '6', qEd: '30', qSls: '20', n: '250',
  },
};

describe('контрольный пример автора: IPE 300', () => {
  it('изгиб 91 %, срез 26 %, прогиб 80 %; промежуточные значения как у автора', () => {
    const p = parseSteelForm(IPE300);
    if (!p.ok) throw new Error('IPE 300 не разобрался');
    expect(formWarnings(p.input)).toEqual([]);
    const r = checkSteelBeam(p.input);
    expect(r.verdict).toBe('ok');
    expect(r.MEd_kNm).toBeCloseTo(135.0, 1);
    expect(r.bending.resistance!).toBeCloseTo(147.6, 1);
    expect(r.VEd_kN).toBeCloseTo(90.0, 1);
    expect(r.shear.resistance).toBeCloseTo(348.3, 1);
    expect(r.deflection.value).toBeCloseTo(19.23, 2);
    expect(r.deflection.limit!).toBeCloseTo(24.0, 2);
    expect(checkRows(r).map((row) => [row.key, row.status, row.percent])).toEqual([
      ['bending', 'ok', 91],
      ['shear', 'ok', 26],
      ['deflection', 'ok', 80],
    ]);
  });

  it('перепутаны Wpl,y и Wel,y (557 и 628): предупреждение, изгиб 103 % — не проходит', () => {
    const p = parseSteelForm({ ...IPE300, values: { ...IPE300.values, Wpl: '557', Wel: '628' } });
    if (!p.ok) throw new Error('форма не разобралась');
    expect(formWarnings(p.input).join(' ')).toMatch(/перепутаны Wpl и Wel/);
    const bending = checkRows(checkSteelBeam(p.input)).find((row) => row.key === 'bending')!;
    expect([bending.status, bending.percent]).toEqual(['fail', 103]);
  });
});

describe('«Заполнить примером» (данные автора, 2026-12-15)', () => {
  const byId = (id: string) => DEMO_EXAMPLES.find((e) => e.id === id)!;
  const run = (id: string) => {
    const p = parseSteelForm(applyDemoExample(byId(id)));
    if (!p.ok) throw new Error(`пример ${id} не разобрался`);
    const rows = checkRows(checkSteelBeam(p.input));
    return { warnings: formWarnings(p.input), rows: rows.map((r) => [r.key, r.status, r.percent]) };
  };

  it('три кнопки с подписями из задания', () => {
    expect(DEMO_EXAMPLES.map((e) => [e.title, e.caption])).toEqual([
      ['Пример 1 — проходит', 'IPE 300, S235, L = 6 м, qEd = 30 кН/м'],
      ['Пример 2 — не проходит', 'та же балка, qEd = 36 кН/м'],
      ['Пример 3 — ошибка ввода', 'перепутаны Wpl,y и Wel,y'],
    ]);
  });

  it('пример 1: поля заполняются данными автора → 91 / 26 / 80, всё проходит', () => {
    expect(applyDemoExample(byId('demo-pass'))).toEqual(IPE300);
    expect(run('demo-pass')).toEqual({
      warnings: [],
      rows: [['bending', 'ok', 91], ['shear', 'ok', 26], ['deflection', 'ok', 80]],
    });
  });

  it('пример 2: qEd 36, qSls 26 → 110 / 31 / 104 (у автора «примерно 110/31/104»), не проходит по изгибу и прогибу', () => {
    expect(applyDemoExample(byId('demo-fail'))).toEqual({ ...IPE300, values: { ...IPE300.values, qEd: '36', qSls: '26' } });
    expect(run('demo-fail')).toEqual({
      warnings: [],
      rows: [['bending', 'fail', 110], ['shear', 'ok', 31], ['deflection', 'fail', 104]],
    });
  });

  it('пример 3: Wpl,y 557 и Wel,y 628 → предупреждение, изгиб 103 %', () => {
    expect(applyDemoExample(byId('demo-swap'))).toEqual({ ...IPE300, values: { ...IPE300.values, Wpl: '557', Wel: '628' } });
    const r = run('demo-swap');
    expect(r.warnings.join(' ')).toMatch(/перепутаны Wpl и Wel/);
    expect(r.rows[0]).toEqual(['bending', 'fail', 103]);
  });

  it('кнопка только заполняет поля: каждый раз новая копия, правка формы не портит пример', () => {
    const f = applyDemoExample(byId('demo-pass'));
    f.values.qEd = '999';
    expect(applyDemoExample(byId('demo-pass')).values.qEd).toBe('30');
  });
});
