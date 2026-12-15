/**
 * PDF-отчёт проверки стальной балки — «расчётная записка» (оформление — report/html.ts):
 * шапка, итог с таблицей проверок, исходные данные, ход расчёта таблицей, предупреждения, пометки.
 * Содержание прежнее (все формулы, пункты норм, предупреждения) — меняется только подача.
 * Чистые функции — их проверяют тесты.
 */

import { documentHtml, escapeHtml, formatReportDate, PHOTO_MARK, reportHeaderHtml, REPORT_DISCLAIMER } from '../report/html';
import type { SteelBeamInput, SteelBeamResult } from '../core/beam/steelBeam';
import type { Explanation } from './explain';
import { plainFormulas } from '../chat/plain-formulas';
import { formWarnings, type SteelForm } from './form';
import { fmt, percentOf } from './summary';

export const STEEL_TITLE = 'Проверка стальной балки по СП РК EN 1993-1-1:2005/2011';
/** Документ, на пункты которого ссылается ход расчёта (в колонке «Пункт» — без повтора названия). */
const SP_PREFIX = 'СП РК EN 1993-1-1:2005/2011, ';

export interface SteelReportData {
  form: SteelForm;
  input: SteelBeamInput;
  result: SteelBeamResult;
  /** Какие поля заполнены по фото. */
  fromPhoto: string[];
  date: Date;
  author?: string;
  /** Объяснение ИИ — только если его запрашивали на экране результата. */
  explanation?: Explanation | null;
}

export function steelReportFileName(designation: string, date: Date): string {
  const name = designation.trim() ? `Балка ${designation.trim()}` : 'Стальная балка';
  return `Проверка — ${name} ${formatReportDate(date)}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
}

// ---------- итог ----------

type Status = 'ok' | 'fail' | 'none';

export interface SummaryRow {
  title: string;
  acting: string;
  resistance: string;
  percent: number | null;
  status: Status;
  /** «проходит», «не проходит», «не проверено»… */
  result: string;
}

const RESULT_TEXT: Record<Status, string> = { ok: 'проходит', fail: 'не проходит', none: 'не проверено' };

/** Строки таблицы «Итог»: действующее, несущая способность, использование, результат. */
export function summaryRows(r: SteelBeamResult, input: SteelBeamInput): SummaryRow[] {
  const computed = r.sectionClass !== null && r.sectionClass !== 4 && r.fy !== null;
  const none = (title: string, acting = '—'): SummaryRow => ({ title, acting, resistance: '—', percent: null, status: 'none', result: RESULT_TEXT.none });
  if (!computed) return [none('Изгиб'), none('Срез'), none('Прогиб')];

  const b = r.bending;
  const bending: SummaryRow =
    b.notDetermined || b.resistance === null || b.utilization === null
      ? {
          title: 'Изгиб',
          acting: `MEd = ${fmt(r.MEd_kNm)} кН·м`,
          resistance: 'не определяется — сечение не проходит по срезу',
          percent: null,
          status: 'none',
          result: 'не определено',
        }
      : {
          title: 'Изгиб',
          acting: `MEd = ${fmt(r.MEd_kNm)} кН·м`,
          resistance: `${b.reducedByShear ? 'M,Rd (с учётом среза)' : 'Mc,Rd'} = ${fmt(b.resistance)} кН·м`,
          percent: percentOf(b.utilization),
          status: b.ok ? 'ok' : 'fail',
          result: RESULT_TEXT[b.ok ? 'ok' : 'fail'],
        };

  const shear: SummaryRow = {
    title: 'Срез',
    acting: `VEd = ${fmt(r.VEd_kN)} кН`,
    resistance: `Vpl,Rd = ${fmt(r.shear.resistance)} кН`,
    percent: percentOf(r.shear.utilization),
    status: r.shear.ok ? 'ok' : 'fail',
    result: RESULT_TEXT[r.shear.ok ? 'ok' : 'fail'],
  };

  const d = r.deflection;
  const deflection: SummaryRow =
    d.limit === null || d.utilization === null
      ? { ...none('Прогиб', `w = ${fmt(d.value, 2)} мм`), resistance: 'допустимый прогиб не задан' }
      : {
          title: 'Прогиб',
          acting: `w = ${fmt(d.value, 2)} мм`,
          resistance: `wlim = ${fmt(d.limit, 2)} мм (L/${input.deflectionLimitN})`,
          percent: percentOf(d.utilization),
          status: d.ok ? 'ok' : 'fail',
          result: RESULT_TEXT[d.ok ? 'ok' : 'fail'],
        };

  return [bending, shear, deflection];
}

export function reportVerdict(r: SteelBeamResult): string {
  return r.verdict === 'ok'
    ? 'Балка проходит проверку'
    : r.verdict === 'fail'
      ? 'Балка не проходит проверку'
      : 'Эта версия не может проверить балку';
}

// ---------- ход расчёта ----------

export interface StepLine {
  formula: string;
  result: string;
}

/**
 * Текст шага расчёта («MEd = q·L²/8 = 30,0·6,00²/8 = 135,0 кН·м; VEd = …») → строки «формула | результат».
 * Только подача: каждая часть текста попадает в одну из колонок, ничего не теряется.
 *  - части — по «; » и по концу предложения «. »;
 *  - «… → итог»: итог — после последней стрелки;
 *  - «X = … = число»: результат — «X = число», формула — всё до последнего «=»;
 *  - часть без «=» и «→» («Сечение — класс 1») — результат целиком.
 */
export function splitStepText(text: string): StepLine[] {
  const parts = text
    .split(/;\s+|\.\s+(?=\S)/)
    .map((p) => p.trim().replace(/\.$/, ''))
    .filter((p) => p !== '');
  return parts.map((p) => {
    const arrow = p.lastIndexOf('→');
    if (arrow >= 0) return { formula: p.slice(0, arrow).trim(), result: p.slice(arrow + 1).trim() };
    const eqs = p.split(' = ');
    if (eqs.length >= 3) return { formula: eqs.slice(0, -1).join(' = '), result: `${eqs[0]} = ${eqs[eqs.length - 1]}` };
    return { formula: '', result: p };
  });
}

/** Пункты норм шага: по одному в строке; у СП РК EN 1993-1-1 название не повторяем (оно в шапке колонки). */
export function refLines(ref: string): string[] {
  return ref.split(/;\s+/).map((x) => (x.startsWith(SP_PREFIX) ? x.slice(SP_PREFIX.length) : x));
}

// ---------- исходные данные ----------

/** Параметр и обозначение для таблицы исходных данных (подписи — как в форме). */
const PARAMS: Record<string, { name: string; sym: string }> = {
  h: { name: 'Высота сечения', sym: 'h' },
  b: { name: 'Ширина полки', sym: 'b' },
  tw: { name: 'Толщина стенки', sym: 'tw (s)' },
  tf: { name: 'Толщина полки', sym: 'tf (t)' },
  r: { name: 'Радиус скругления', sym: 'r' },
  A: { name: 'Площадь сечения', sym: 'A' },
  Iy: { name: 'Момент инерции', sym: 'Iy (Ix)' },
  Wpl: { name: 'Пластический момент сопротивления', sym: 'Wpl,y' },
  Wel: { name: 'Упругий момент сопротивления', sym: 'Wel,y (Wx)' },
  L: { name: 'Пролёт', sym: 'L' },
  qEd: { name: 'Расчётная нагрузка (для прочности)', sym: 'qEd' },
  qSls: { name: 'Нагрузка для прогиба (эксплуатационная)', sym: 'q' },
};
const UNITS: Record<string, string> = { h: 'мм', b: 'мм', tw: 'мм', tf: 'мм', r: 'мм', A: 'см²', Iy: 'см⁴', Wpl: 'см³', Wel: 'см³', L: 'м', qEd: 'кН/м', qSls: 'кН/м' };

export function buildSteelReportHtml(r: SteelReportData): string {
  const e = escapeHtml;
  const photo = (key: string) => (r.fromPhoto.includes(key) ? ` ${PHOTO_MARK}` : '');
  const row = (name: string, sym: string, value: string, unit: string, key?: string) =>
    `<tr><td>${e(name)}${key ? photo(key) : ''}</td><td class="sym">${e(sym)}</td><td class="${/^[-\d\s,.]+$|^L\/\d/.test(value) ? 'num' : 'text'}">${e(value)}</td><td class="unit">${e(unit)}</td></tr>`;
  const field = (key: string) => row(PARAMS[key].name, PARAMS[key].sym, r.form.values[key] ?? '', UNITS[key], key);
  const sub = (title: string) => `<tr class="sub"><td colspan="4">${e(title)}</td></tr>`;

  const inputRows = [
    sub('Профиль'),
    row('Обозначение профиля', '—', r.form.designation.trim() || '—', ''),
    ...['h', 'b', 'tw', 'tf', 'r', 'A', 'Iy', 'Wpl', 'Wel'].map(field),
    sub('Материал'),
    row('Сталь', '—', r.form.grade, ''),
    row('Предел текучести', 'fy', r.result.fy === null ? '—' : String(r.result.fy), 'Н/мм²'),
    sub('Схема и нагрузки: прокатный двутавр, шарнирная балка, равномерная нагрузка по всему пролёту'),
    ...['L', 'qEd', 'qSls'].map(field),
    row('Предельный прогиб', 'wlim', r.input.deflectionLimitN === null ? 'не задан' : `L/${r.form.values.n}`, ''),
  ].join('');

  const summary = summaryRows(r.result, r.input)
    .map(
      (s) =>
        `<tr><td>${e(s.title)}</td><td>${e(s.acting)}</td><td>${e(s.resistance)}</td><td class="num">${s.percent === null ? '—' : s.percent}</td><td class="res-${s.status}">${e(s.result)}</td></tr>`,
    )
    .join('');

  const steps = r.result.steps
    .map((s, i) => {
      const lines = splitStepText(s.text);
      const refs = refLines(s.ref).map(e).join('<br>');
      return lines
        .map((l, j) => {
          const head =
            j === 0
              ? `<td class="num" rowspan="${lines.length}">${i + 1}</td><td rowspan="${lines.length}">${e(s.title)}</td>`
              : '';
          const ref = j === 0 ? `<td class="ref" rowspan="${lines.length}">${refs}</td>` : '';
          return `<tr>${head}<td>${e(l.formula) || '—'}</td><td>${e(l.result)}</td>${ref}</tr>`;
        })
        .join('');
    })
    .join('');

  const warnings = [...r.result.reasons, ...formWarnings(r.input)];
  const warningsHtml = warnings.length
    ? `<h2>Предупреждения</h2><ul class="list">${warnings.map((w) => `<li>${e(w)}</li>`).join('')}</ul>`
    : '';

  const notes = r.result.notes.filter((n) => n !== REPORT_DISCLAIMER);
  const notesHtml = notes.length ? `<h2>Пометки</h2><ul class="list">${notes.map((n) => `<li>${e(n)}</li>`).join('')}</ul>` : '';

  const ex = r.explanation;
  const explanationHtml = ex
    ? `<h2>Объяснение ИИ</h2>
<p>${e(plainFormulas(ex.answer)).replace(/\n/g, '<br>')}</p>
<p class="lead"><i>${e(ex.disclaimer)}</i></p>
${ex.sources.length ? `<p class="lead">Источники объяснения:</p><ul class="list">${ex.sources.map((s) => `<li>${e(s.label)}${s.title ? ` — ${e(s.title)}` : ''}</li>`).join('')}</ul>` : ''}`
    : '';

  const body = `${reportHeaderHtml({ title: 'Проверка стальной балки', subtitle: 'СП РК EN 1993-1-1:2005/2011', date: r.date, author: r.author })}

<h2>Итог</h2>
<p class="verdict">${e(reportVerdict(r.result))}</p>
<table>
  <colgroup><col style="width:12%"><col style="width:23%"><col style="width:31%"><col style="width:17%"><col style="width:17%"></colgroup>
  <thead><tr><th>Проверка</th><th>Действующее</th><th>Несущая способность</th><th class="num">Использование, %</th><th>Результат</th></tr></thead>
  <tbody>${summary}</tbody>
</table>

<h2>Исходные данные</h2>
<table>
  <colgroup><col style="width:50%"><col style="width:18%"><col style="width:20%"><col style="width:12%"></colgroup>
  <thead><tr><th>Параметр</th><th>Обозначение</th><th class="num">Значение</th><th>Ед.</th></tr></thead>
  <tbody>${inputRows}</tbody>
</table>

<h2>Ход расчёта</h2>
<table>
  <colgroup><col style="width:5%"><col style="width:14%"><col style="width:37%"><col style="width:21%"><col style="width:23%"></colgroup>
  <thead><tr><th class="num">№</th><th>Что считаем</th><th>Формула</th><th>Результат</th><th>Пункт СП РК EN&nbsp;1993‑1‑1</th></tr></thead>
  <tbody>${steps}</tbody>
</table>
${warningsHtml}
${notesHtml}
${explanationHtml}`;

  return documentHtml({ title: steelReportFileName(r.form.designation, r.date), body });
}
