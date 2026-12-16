/**
 * PDF-отчёты — оформление «расчётная записка» (2026-12-15): А4, поля 20 мм, один шрифт, один акцент —
 * тёмно-синий #1C2541; таблицы с тонкими серыми линиями, шапки таблиц светло-серые; цвет только у ячейки
 * «Результат» (светло-зелёная / светло-красная). Числа в таблицах — по правому краю, единицы — отдельно.
 * Внизу каждой страницы — предупреждение и «стр. N из M» (дорисовываются в готовый PDF: report/pdf-footer.ts).
 * HTML, из которого expo-print делает PDF. Оформление всегда светлое. Чистые функции — их проверяют тесты.
 */

import { HTML_SYSTEM_FONT, iconSvg } from '../brand/icon';
import { formatNumber, parseNumber } from '../calculators/engine';
import { isFraction, type CalcStep, type Formula } from '../calculators/formula';
import type { CalculatorDef } from '../calculators/types';

/** Предупреждение на экране результата и в отчёте (правило проекта № 6). */
export const REPORT_DISCLAIMER = 'Предварительный расчёт, не заменяет проверку инженером.';
/** Нижний колонтитул каждой страницы PDF. */
export const REPORT_FOOTER_TEXT = 'Предварительный расчёт, не заменяет проверку инженером и текст нормы';

/** Шрифт отчёта: Manrope (подключается в report/fonts.ts), запасной — системный. */
export const REPORT_FONT_FAMILY = `Manrope, ${HTML_SYSTEM_FONT}`;
/** Поля листа, мм. */
export const REPORT_MARGIN_MM = 20;

export interface ReportData {
  calc: CalculatorDef;
  /** Значения полей формы в момент расчёта (как ввёл пользователь). */
  inputs: Record<string, string>;
  /** Какие поля заполнены по фото. */
  fromPhoto: string[];
  values: Record<string, number>;
  steps: CalcStep[];
  date: Date;
  /** «Иванов И. И. · ИДМП · 2 курс» — только если в профиле заполнено ФИО. */
  author?: string;
}

/** Экранирование для HTML: названия и ФИО не должны ломать разметку. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Формула → HTML: дробь «этажом» через inline-flex. */
export function formulaToHtml(f: Formula): string {
  return f
    .map((p) =>
      isFraction(p)
        ? `<span class="frac"><span class="num">${formulaToHtml(p.frac[0])}</span><span class="den">${formulaToHtml(p.frac[1])}</span></span>`
        : escapeHtml(p),
    )
    .join('');
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 23.11.2026 */
export function formatReportDate(d: Date): string {
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Имя файла: «Расчёт — Балка 23.11.2026.pdf» (без символов, запрещённых в именах файлов). */
export function reportFileName(calc: CalculatorDef, date: Date): string {
  const short = calc.title.split(':')[0].trim();
  return `Расчёт — ${short} ${formatReportDate(date)}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
}

/** Значение поля для таблицы исходных данных. */
function inputValue(calc: CalculatorDef, key: string, raw: string): string {
  const field = calc.fields.find((f) => f.key === key)!;
  if (field.kind === 'choice') return field.options.find((o) => o.value === raw)?.label ?? raw;
  const n = parseNumber(raw);
  return Number.isFinite(n) ? formatNumber(n, 6) : raw;
}

/** Маленький логотип для шапки (значок «Стройка» без названия — название пишется рядом текстом). */
export const LOGO_SVG = iconSvg({ rounded: true, small: true, size: 26 });

/** Пометка «по фото» у исходного значения. */
export const PHOTO_MARK = '<span class="photo">(по фото)</span>';

/** Правило листа: поля 20 мм (в браузере). На iPhone поля задаёт expo-print (margins), правило заменяется на PAGE_RULE_NO_MARGIN. */
export const PAGE_RULE = `@page { size: A4; margin: ${REPORT_MARGIN_MM}mm; }`;
export const PAGE_RULE_NO_MARGIN = '@page { size: A4; margin: 0; }';

/** Цвета отчёта. */
export const C = {
  navy: '#1C2541',
  blue: '#2563EB',
  okBg: '#DFF3E4',
  okText: '#146C2E',
  okBar: '#22A447',
  failBg: '#FBE2E2',
  failText: '#A3191B',
  failBar: '#E0393B',
  line: '#C9CED8',
  grey: '#5B6475',
} as const;

export const REPORT_STYLE = `
  :root { color-scheme: light only; }
  ${PAGE_RULE}
  /* Без этого iPhone (и браузеры) при печати выбрасывают заливки и цветные линии. */
  *, *::before, *::after { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; color-adjust: exact !important; }
  html, body { background: #ffffff !important; color: #1f2533 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: ${REPORT_FONT_FAMILY}; font-size: 10pt; line-height: 1.35; margin: 0; }
  .doc-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 6px; border-bottom: 1px solid ${C.line}; margin-bottom: 10px; }
  .brand { display: flex; align-items: center; gap: 7px; font-weight: 700; font-size: 11pt; color: ${C.navy}; white-space: nowrap; }
  .brand svg { display: block; }
  .doc-info { text-align: right; font-size: 9pt; color: ${C.grey}; line-height: 1.35; }
  .doc-info .doc-title { font-size: 11pt; font-weight: 700; color: ${C.navy}; }
  h2 { font-size: 12pt; font-weight: 700; color: ${C.navy}; margin: 10px 0 5px; page-break-after: avoid; }
  h3 { font-size: 10pt; font-weight: 700; color: ${C.navy}; margin: 0 0 4px; }
  .lead { color: ${C.grey}; font-size: 9pt; margin: 0 0 6px; }
  /* Итог плашкой. */
  .banner { display: flex; align-items: center; gap: 10px; padding: 7px 12px; border-radius: 8px; font-size: 13pt; font-weight: 700; margin-bottom: 7px; }
  .banner svg { flex: none; display: block; }
  .banner.ok { background: ${C.okBg}; color: ${C.okText}; border: 1px solid #A9DDB7; }
  .banner.fail { background: ${C.failBg}; color: ${C.failText}; border: 1px solid #EFB0B0; }
  .banner.none { background: #FFF4DB; color: #8A5A00; border: 1px solid #F0D48A; }
  .banner.info { background: #E8ECF6; color: ${C.navy}; border: 1px solid #C5CDE2; }
  .banner .sub { display: block; font-size: 9pt; font-weight: 400; color: ${C.grey}; margin-top: 1px; }
  .cards { display: flex; gap: 8px; flex-wrap: wrap; page-break-inside: avoid; }
  .card { flex: 1 1 0; min-width: 28%; border: 1px solid ${C.line}; border-radius: 8px; padding: 6px 9px; page-break-inside: avoid; }
  .card-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 9pt; color: ${C.grey}; }
  .card-head b { color: ${C.navy}; font-size: 10pt; }
  .big { font-size: 19pt; font-weight: 700; line-height: 1.1; margin: 1px 0 3px; font-variant-numeric: tabular-nums; }
  .big small { font-size: 11pt; font-weight: 700; }
  .big.ok, .st.ok { color: ${C.okText}; }
  .big.fail, .st.fail { color: ${C.failText}; }
  .big.none, .big.info, .st.none { color: ${C.navy}; }
  .bar { height: 7px; border-radius: 4px; background: #E6E8EE; overflow: hidden; }
  .bar > i { display: block; height: 7px; border-radius: 4px; }
  .bar > i.ok { background: ${C.okBar}; } .bar > i.fail { background: ${C.failBar}; }
  .card .cap { font-size: 8.5pt; color: ${C.grey}; margin-top: 4px; }
  /* Схема. */
  .scheme { display: flex; gap: 12px; align-items: center; border: 1px solid ${C.line}; border-radius: 8px; padding: 6px 10px; page-break-inside: avoid; }
  .scheme svg { display: block; }
  .scheme-cap { font-size: 8.5pt; color: ${C.grey}; text-align: center; margin-top: 2px; }
  /* Таблицы исходных данных. */
  .cols { display: flex; gap: 10px; align-items: flex-start; }
  .cols > div { flex: 1 1 0; display: flex; flex-direction: column; gap: 8px; }
  .cols > div:first-child { flex-grow: 1.12; }
  table { width: 100%; border-collapse: collapse; font-size: 8.8pt; line-height: 1.3; page-break-inside: avoid; }
  th, td { text-align: left; padding: 2px 5px; border: 1px solid ${C.line}; vertical-align: top; }
  thead th { background: ${C.navy}; color: #ffffff; font-weight: 700; border-color: ${C.navy}; }
  tbody tr:nth-child(even) td { background: #F2F4F8; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  td.num { white-space: nowrap; }
  td.unit { white-space: nowrap; color: ${C.grey}; }
  td.sym { white-space: nowrap; }
  .photo { color: ${C.grey}; font-size: 8pt; white-space: nowrap; }
  /* Ход расчёта блоками. */
  .step { border-bottom: 1px solid #E3E6EC; padding: 4px 0 4px; page-break-inside: avoid; }
  .step-head { display: flex; align-items: center; gap: 7px; font-weight: 700; color: ${C.navy}; font-size: 10pt; margin-bottom: 2px; }
  .step-n { flex: none; width: 18px; height: 18px; border-radius: 9px; background: ${C.blue}; color: #ffffff; font-size: 8.5pt; font-weight: 700; text-align: center; line-height: 18px; }
  .step-line { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-left: 25px; font-size: 9.3pt; }
  .step-f { flex: 1 1 auto; }
  .step-r { flex: none; max-width: 42%; text-align: right; font-weight: 700; color: ${C.navy}; }
  .step-r.ok { color: ${C.okText}; } .step-r.fail { color: ${C.failText}; }
  .step-ref { padding-left: 25px; font-size: 8pt; color: ${C.grey}; margin-top: 1px; }
  .frac { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; margin: 0 2px; font-size: 0.95em; }
  .frac > .num { border-bottom: 1px solid currentColor; padding: 0 2px 1px; }
  .frac > .den { padding: 1px 2px 0; }
  /* Рамки. */
  .box { border-radius: 8px; padding: 6px 11px; margin-top: 8px; page-break-inside: avoid; font-size: 9pt; }
  .box h3 { margin-bottom: 3px; }
  .box.note { background: #FFF8DB; border: 1px solid #EBD58A; }
  .box.warn { background: #FFEBDD; border: 1px solid #F2B38A; }
  .box ul { margin: 0; padding-left: 15px; } .box li { margin: 1px 0; }
  ol.refs { margin: 0; padding-left: 18px; font-size: 8pt; line-height: 1.3; color: ${C.grey}; }
  ol.refs li { margin: 0; }
  .doc-footer { margin-top: 14px; padding-top: 6px; border-top: 1px solid ${C.line}; color: ${C.grey}; font-size: 8.5pt; }
  body.stamped .doc-footer { display: none; }
`;

/** Значок в круге: галочка («проходит»), крестик («не проходит») или «!». */
export function statusSvg(kind: 'ok' | 'fail' | 'none' | 'info', size = 22): string {
  const fill = kind === 'ok' ? C.okBar : kind === 'fail' ? C.failBar : kind === 'none' ? '#D99A00' : C.navy;
  const mark =
    kind === 'ok'
      ? '<path d="M6.5 12.3l3.6 3.6 7.4-7.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
      : kind === 'fail'
        ? '<path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>'
        : '<path d="M12 6.5v7M12 17.2v.3" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="${fill}"/>${mark}</svg>`;
}

/** Шапка одной строкой: слева логотип и «StructCheck», справа — что за отчёт, норма, дата, автор. */
export function reportHeaderHtml(o: { title: string; subtitle?: string; date: Date; author?: string }): string {
  const date = formatReportDate(o.date);
  const time = `${pad2(o.date.getHours())}:${pad2(o.date.getMinutes())}`;
  return `<div class="doc-head">
  <div class="brand">${LOGO_SVG}<span>StructCheck</span></div>
  <div class="doc-info">
    <div class="doc-title">${escapeHtml(o.title)}</div>
    <div>${o.subtitle ? `${escapeHtml(o.subtitle)} · ` : ''}${date}, ${time}</div>
    ${o.author ? `<div>Выполнил: ${escapeHtml(o.author)}</div>` : ''}
  </div>
</div>`;
}

/** Рамка со списком: пометки (светло-жёлтая) или предупреждения. */
export function boxHtml(kind: 'note' | 'warn', title: string, items: string[]): string {
  if (items.length === 0) return '';
  return `<div class="box ${kind}"><h3>${escapeHtml(title)}</h3><ul>${items.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul></div>`;
}

/**
 * Предупреждение в конце документа. В PDF на телефоне его заменяет колонтитул на каждой странице
 * (класс stamped на body); если колонтитул дорисовать не удалось — остаётся этот блок.
 */
export function docFooterHtml(): string {
  return `<div class="doc-footer">${REPORT_FOOTER_TEXT}. ${REPORT_DISCLAIMER}</div>`;
}

export function documentHtml(o: { title: string; body: string }): string {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light only">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(o.title)}</title>
<style>${REPORT_STYLE}</style>
</head>
<body>
${o.body}
${docFooterHtml()}
</body>
</html>`;
}

/** Ход расчёта блоками: номер, название, формула, подстановка и итог. */
export function stepsHtml(steps: CalcStep[]): string {
  const e = escapeHtml;
  return steps
    .map(
      (s, i) => `<div class="step">
  <div class="step-head"><span class="step-n">${i + 1}</span>${e(s.title)}</div>
  <div class="step-line"><span class="step-f">${formulaToHtml(s.formula)}</span></div>
  <div class="step-line"><span class="step-f">${formulaToHtml(s.substituted)}</span><span class="step-r">= ${e(formatNumber(s.value, s.digits ?? 3))}${s.unit ? ` ${e(s.unit)}` : ''}</span></div>
</div>`,
    )
    .join('');
}

/** Отчёт калькулятора (сопромат, единицы, площади, уклон): итог плашкой и карточками, исходные данные, шаги-блоки. */
export function buildReportHtml(r: ReportData): string {
  const { calc } = r;
  const e = escapeHtml;

  const cards = calc.outputs
    .map(
      (o) => `<div class="card">
  <div class="card-head"><b>${e(o.label)}</b></div>
  <div class="big info">${e(formatNumber(r.values[o.key], o.digits ?? 3))}${o.unit ? ` <small>${e(o.unit)}</small>` : ''}</div>
</div>`,
    )
    .join('');

  const inputRows = calc.fields
    .map((f) => {
      const photo = r.fromPhoto.includes(f.key) ? ` ${PHOTO_MARK}` : '';
      return `<tr><td>${e(f.label)}${photo}</td><td class="num">${e(inputValue(calc, f.key, r.inputs[f.key] ?? ''))}</td><td class="unit">${e(f.kind === 'number' ? (f.unit ?? '') : '')}</td></tr>`;
    })
    .join('');

  const steps = stepsHtml(r.steps);

  const body = `${reportHeaderHtml({ title: calc.title, subtitle: 'Расчёт без норм', date: r.date, author: r.author })}

<h2>Итог</h2>
<div class="banner info">${statusSvg('info')}<span>${e(calc.title)}${calc.formula ? `<span class="sub">${e(calc.formula)}</span>` : ''}</span></div>
<div class="cards">${cards}</div>

<h2>Исходные данные</h2>
<table>
  <thead><tr><th>Параметр</th><th class="num">Значение</th><th>Ед.</th></tr></thead>
  <tbody>${inputRows}</tbody>
</table>

<h2>Ход расчёта</h2>
${steps}
${boxHtml('note', 'Пометки', calc.notes ?? [])}`;

  return documentHtml({ title: reportFileName(calc, r.date), body });
}
