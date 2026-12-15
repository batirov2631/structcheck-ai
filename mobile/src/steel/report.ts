/**
 * PDF-отчёт проверки стальной балки (оформление — report/html.ts): шапка; итог плашкой и тремя карточками
 * (как экран «Результат»); схема балки и сечение; исходные данные в две колонки; ход расчёта шагами-блоками
 * с короткой ссылкой на пункт; предупреждения; пометки в жёлтой рамке; полные «Нормативные ссылки» в конце.
 * Содержание прежнее (все формулы, пункты норм, предупреждения) — меняется только подача.
 * Чистые функции — их проверяют тесты.
 */

import { boxHtml, documentHtml, escapeHtml, formatReportDate, PHOTO_MARK, reportHeaderHtml, REPORT_DISCLAIMER, statusSvg } from '../report/html';
import type { SteelBeamInput, SteelBeamResult } from '../core/beam/steelBeam';
import type { Explanation } from './explain';
import { plainFormulas } from '../chat/plain-formulas';
import { formWarnings, type SteelForm } from './form';
import { fmt, percentOf } from './summary';

export const STEEL_TITLE = 'Проверка стальной балки по СП РК EN 1993-1-1:2005/2011';
/** Полное и короткое название основного документа. */
const SP_FULL = 'СП РК EN 1993-1-1:2005/2011';
const SP_SHORT = 'СП РК EN 1993-1-1';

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

/** Ссылки шага по отдельности: «СП РК EN 1993-1-1:2005/2011, п. 6.2.5, формулы …, стр. 51 (PDF 63)». */
export function refParts(ref: string): string[] {
  return ref.split(/;\s+/).map((x) => x.trim()).filter((x) => x !== '');
}

/** Короткая ссылка для шага: без страниц и «(PDF …)», название СП — без года («СП РК EN 1993-1-1, п. 6.2.5»). */
export function shortRef(ref: string): string {
  const short = refParts(ref).map((x) => x.replace(/,\s*стр\..*$/, '').replace(SP_FULL, SP_SHORT));
  return [...new Set(short)].join('; ');
}

/** Все ссылки отчёта целиком (со страницами) — для раздела «Нормативные ссылки», без повторов. */
export function allRefs(refs: readonly string[]): string[] {
  return [...new Set(refs.flatMap(refParts))];
}


// ---------- итог: карточки ----------

/** Подпись карточки: «MEd = 135,0 из Mc,Rd = 147,6 кН·м». */
export function cardCaption(key: 'bending' | 'shear' | 'deflection', r: SteelBeamResult, input: SteelBeamInput): string {
  const computed = r.sectionClass !== null && r.sectionClass !== 4 && r.fy !== null;
  if (!computed) return 'Не проверено';
  if (key === 'bending') {
    const b = r.bending;
    if (b.notDetermined || b.resistance === null) return `MEd = ${fmt(r.MEd_kNm)} кН·м; не определяется — сечение не проходит по срезу`;
    return `MEd = ${fmt(r.MEd_kNm)} из ${b.reducedByShear ? 'M,Rd (с учётом среза)' : 'Mc,Rd'} = ${fmt(b.resistance)} кН·м`;
  }
  if (key === 'shear') return `VEd = ${fmt(r.VEd_kN)} из Vpl,Rd = ${fmt(r.shear.resistance)} кН`;
  const d = r.deflection;
  if (d.limit === null) return `w = ${fmt(d.value, 2)} мм; допустимый прогиб не задан — не проверено`;
  return `w = ${fmt(d.value, 2)} из wlim = ${fmt(d.limit, 2)} мм (L/${input.deflectionLimitN})`;
}

// ---------- схема ----------

/** Схема: балка на двух шарнирных опорах, равномерная нагрузка стрелками, q сверху и размер L снизу. */
export function beamSchemeSvg(q: string, L: string): string {
  const x0 = 40;
  const x1 = 380;
  const y = 74;
  const arrows = Array.from({ length: 11 }, (_, i) => x0 + ((x1 - x0) * i) / 10)
    .map((x) => `<path d="M${x} 40V${y - 6}" stroke="#D97706" stroke-width="1.4"/><path d="M${x - 3.5} ${y - 11}L${x} ${y - 4}L${x + 3.5} ${y - 11}Z" fill="#D97706"/>`)
    .join('');
  const support = (x: number, roller: boolean) =>
    `<path d="M${x} ${y + 2}L${x - 9} ${y + 17}H${x + 9}Z" fill="#fff" stroke="#1C2541" stroke-width="1.6"/>` +
    (roller ? `<path d="M${x - 13} ${y + 21}H${x + 13}" stroke="#1C2541" stroke-width="1.6"/>` : '') +
    `<path d="M${x - 13} ${y + (roller ? 25 : 18)}H${x + 13}" stroke="#1C2541" stroke-width="1.6"/>` +
    Array.from({ length: 5 }, (_, i) => `<path d="M${x - 11 + i * 6} ${y + (roller ? 25 : 18)}l-4 5" stroke="#1C2541" stroke-width="1"/>`).join('');
  const dimY = 122;
  return `<svg width="372" height="124" viewBox="0 0 420 140">
  <path d="M${x0} 40H${x1}" stroke="#D97706" stroke-width="1.4"/>
  ${arrows}
  <text x="${(x0 + x1) / 2}" y="30" text-anchor="middle" font-size="12" font-weight="700" fill="#1C2541">qEd = ${escapeHtml(q)} кН/м</text>
  <rect x="${x0}" y="${y - 3}" width="${x1 - x0}" height="6" fill="#1C2541"/>
  ${support(x0, false)}${support(x1, true)}
  <path d="M${x0} ${dimY - 8}V${dimY + 6}M${x1} ${dimY - 8}V${dimY + 6}M${x0} ${dimY}H${x1}" stroke="#5B6475" stroke-width="1"/>
  <path d="M${x0} ${dimY}l7 -3v6zM${x1} ${dimY}l-7 -3v6z" fill="#5B6475"/>
  <rect x="${(x0 + x1) / 2 - 34}" y="${dimY - 9}" width="68" height="18" fill="#fff"/>
  <text x="${(x0 + x1) / 2}" y="${dimY + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#1C2541">L = ${escapeHtml(L)} м</text>
</svg>`;
}

/** Маленькое сечение двутавра с размерами h и b (пропорции — по введённым h, b, tw, tf). */
export function sectionSvg(form: SteelForm): string {
  const num = (k: string) => parseFloat((form.values[k] ?? '').replace(',', '.'));
  const h = num('h');
  const b = num('b');
  const okDims = h > 0 && b > 0;
  const H = 84;
  const scale = okDims ? H / h : 1;
  const W = okDims ? Math.min(Math.max(b * scale, 30), 90) : 48;
  const tf = okDims && num('tf') > 0 ? Math.max(num('tf') * scale, 4) : 6;
  const tw = okDims && num('tw') > 0 ? Math.max(num('tw') * scale, 3) : 4;
  const cx = 62;
  const top = 12;
  const path = `M${cx - W / 2} ${top}h${W}v${tf}h${-(W - tw) / 2}v${H - 2 * tf}h${(W - tw) / 2}v${tf}h${-W}v${-tf}h${(W - tw) / 2}v${-(H - 2 * tf)}h${-(W - tw) / 2}z`;
  const rx = cx + W / 2 + 12;
  const by = top + H + 14;
  return `<svg width="128" height="112" viewBox="0 0 150 132">
  <path d="${path}" fill="#DCE3F0" stroke="#1C2541" stroke-width="1.4"/>
  <path d="M${rx} ${top}V${top + H}M${rx - 4} ${top}h8M${rx - 4} ${top + H}h8" stroke="#5B6475" stroke-width="1"/>
  <text x="${rx + 5}" y="${top + H / 2 + 4}" font-size="11" fill="#1C2541">h = ${escapeHtml(form.values.h ?? '')}</text>
  <path d="M${cx - W / 2} ${by}H${cx + W / 2}M${cx - W / 2} ${by - 4}v8M${cx + W / 2} ${by - 4}v8" stroke="#5B6475" stroke-width="1"/>
  <text x="${cx}" y="${by + 14}" text-anchor="middle" font-size="11" fill="#1C2541">b = ${escapeHtml(form.values.b ?? '')} мм</text>
</svg>`;
}

// ---------- исходные данные ----------

/** Параметр и обозначение для таблицы исходных данных (подписи — как в форме). */
const PARAMS: Record<string, { name: string; sym: string; unit: string }> = {
  h: { name: 'Высота сечения', sym: 'h', unit: 'мм' },
  b: { name: 'Ширина полки', sym: 'b', unit: 'мм' },
  tw: { name: 'Толщина стенки', sym: 'tw (s)', unit: 'мм' },
  tf: { name: 'Толщина полки', sym: 'tf (t)', unit: 'мм' },
  r: { name: 'Радиус скругления', sym: 'r', unit: 'мм' },
  A: { name: 'Площадь сечения', sym: 'A', unit: 'см²' },
  Iy: { name: 'Момент инерции', sym: 'Iy (Ix)', unit: 'см⁴' },
  Wpl: { name: 'Пластический момент сопротивления', sym: 'Wpl,y', unit: 'см³' },
  Wel: { name: 'Упругий момент сопротивления', sym: 'Wel,y (Wx)', unit: 'см³' },
  L: { name: 'Пролёт', sym: 'L', unit: 'м' },
  qEd: { name: 'Расчётная нагрузка (для прочности)', sym: 'qEd', unit: 'кН/м' },
  qSls: { name: 'Нагрузка для прогиба (эксплуатационная)', sym: 'q', unit: 'кН/м' },
};

/** «проходит / не проходит» в результате шага — цветом. */
function resultTone(result: string): '' | 'ok' | 'fail' {
  if (/не проходит|>\s*1,0/.test(result)) return 'fail';
  if (/проходит|≤\s*1,0/.test(result)) return 'ok';
  return '';
}

export function buildSteelReportHtml(r: SteelReportData): string {
  const e = escapeHtml;
  const photo = (key: string) => (r.fromPhoto.includes(key) ? ` ${PHOTO_MARK}` : '');
  const row = (name: string, sym: string, value: string, unit: string, key?: string) =>
    `<tr><td>${e(name)}${key ? photo(key) : ''}</td><td class="sym">${e(sym)}</td><td class="num">${e(value)}</td><td class="unit">${e(unit)}</td></tr>`;
  const field = (key: string) => row(PARAMS[key].name, PARAMS[key].sym, r.form.values[key] ?? '', PARAMS[key].unit, key);
  const table = (title: string, rows: string[]) =>
    `<table><colgroup><col style="width:50%"><col style="width:18%"><col style="width:18%"><col style="width:14%"></colgroup>
<thead><tr><th>${e(title)}</th><th>Обозн.</th><th class="num">Значение</th><th>Ед.</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;

  const profile = table('Профиль', [row('Обозначение профиля', '—', r.form.designation.trim() || '—', ''), ...['h', 'b', 'tw', 'tf', 'r', 'A', 'Iy', 'Wpl', 'Wel'].map(field)]);
  const material = table('Материал', [row('Сталь', '—', r.form.grade, ''), row('Предел текучести', 'fy', r.result.fy === null ? '—' : String(r.result.fy), 'Н/мм²')]);
  const loads = table('Нагрузки', [
    ...['L', 'qEd', 'qSls'].map(field),
    row('Предельный прогиб', 'wlim', r.input.deflectionLimitN === null ? 'не задан' : `L/${r.form.values.n}`, ''),
  ]);

  const rows = summaryRows(r.result, r.input);
  const keys = ['bending', 'shear', 'deflection'] as const;
  const cards = rows
    .map((s, i) => {
      const width = s.percent === null ? 0 : Math.min(s.percent, 100);
      return `<div class="card">
  <div class="card-head"><b>${e(s.title)}</b><span class="st ${s.status}">${e(s.result)}</span></div>
  <div class="big ${s.status}">${s.percent === null ? '—' : `${s.percent}<small> %</small>`}</div>
  <div class="bar"><i class="${s.status}" style="width:${width}%"></i></div>
  <div class="cap">${e(cardCaption(keys[i], r.result, r.input))}</div>
</div>`;
    })
    .join('');

  const verdict = r.result.verdict === 'ok' ? 'ok' : r.result.verdict === 'fail' ? 'fail' : 'none';

  const steps = r.result.steps
    .map((s, i) => {
      const lines = splitStepText(s.text)
        .map((l) => {
          const tone = resultTone(l.result);
          return `<div class="step-line"><span class="step-f">${e(l.formula)}</span><span class="step-r${tone ? ` ${tone}` : ''}">${e(l.result)}</span></div>`;
        })
        .join('');
      return `<div class="step">
  <div class="step-head"><span class="step-n">${i + 1}</span>${e(s.title)}</div>
  ${lines}
  <div class="step-ref">${e(shortRef(s.ref))}</div>
</div>`;
    })
    .join('');

  const warnings = [...r.result.reasons, ...formWarnings(r.input)];
  const notes = r.result.notes.filter((n) => n !== REPORT_DISCLAIMER);
  const refs = allRefs(r.result.steps.map((s) => s.ref));

  const ex = r.explanation;
  const explanationHtml = ex
    ? `<h2>Объяснение ИИ</h2>
<p>${e(plainFormulas(ex.answer)).replace(/\n/g, '<br>')}</p>
<p class="lead"><i>${e(ex.disclaimer)}</i></p>
${ex.sources.length ? `<p class="lead">Источники объяснения:</p><ol class="refs">${ex.sources.map((s) => `<li>${e(s.label)}${s.title ? ` — ${e(s.title)}` : ''}</li>`).join('')}</ol>` : ''}`
    : '';

  const body = `${reportHeaderHtml({ title: 'Проверка стальной балки', subtitle: SP_FULL, date: r.date, author: r.author })}

<div class="banner ${verdict}">${statusSvg(verdict, 26)}<span>${e(reportVerdict(r.result))}</span></div>
<div class="cards">${cards}</div>

<h2>Расчётная схема</h2>
<div class="scheme">
  <div style="flex:1 1 auto">${beamSchemeSvg(r.form.values.qEd ?? '', r.form.values.L ?? '')}
    <div class="scheme-cap">Прокатный двутавр, шарнирная балка, равномерная нагрузка по всему пролёту</div></div>
  <div style="flex:none">${sectionSvg(r.form)}<div class="scheme-cap">${e(r.form.designation.trim() || 'Сечение')}</div></div>
</div>

<h2>Исходные данные</h2>
<div class="cols"><div>${profile}</div><div>${material}${loads}</div></div>
${boxHtml('warn', 'Предупреждения', warnings)}

<h2>Ход расчёта</h2>
${steps}
${boxHtml('note', 'Пометки', notes)}
${explanationHtml}

<h2>Нормативные ссылки</h2>
<ol class="refs">${refs.map((x) => `<li>${e(x)}</li>`).join('')}</ol>`;

  return documentHtml({ title: steelReportFileName(r.form.designation, r.date), body });
}
