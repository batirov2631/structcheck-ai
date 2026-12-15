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

export const REPORT_STYLE = `
  :root { color-scheme: light only; }
  ${PAGE_RULE}
  * { box-sizing: border-box; }
  html, body { background: #ffffff !important; color: #1f2533 !important; }
  body { font-family: ${REPORT_FONT_FAMILY}; font-size: 10pt; line-height: 1.35; margin: 0; }
  .doc-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 6px; border-bottom: 0.75pt solid #c9ced8; margin-bottom: 4px; }
  .brand { display: flex; align-items: center; gap: 7px; font-weight: 700; font-size: 11pt; color: #1C2541; white-space: nowrap; }
  .brand svg { display: block; }
  .doc-info { text-align: right; font-size: 9.5pt; color: #4a5263; line-height: 1.35; }
  .doc-info .doc-title { font-size: 11pt; font-weight: 700; color: #1C2541; }
  h2 { font-size: 12pt; font-weight: 700; color: #1C2541; margin: 12px 0 5px; page-break-after: avoid; }
  .verdict { font-size: 11.5pt; font-weight: 700; color: #1C2541; margin: 0 0 6px; }
  .lead { color: #4a5263; font-size: 9.5pt; margin: 0 0 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 9pt; line-height: 1.3; table-layout: fixed; }
  th, td { text-align: left; padding: 2.5px 5px; border: 0.5pt solid #c9ced8; vertical-align: top; overflow-wrap: break-word; }
  th { background: #eef0f4; color: #1C2541; font-weight: 700; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  td.num { white-space: nowrap; }
  td.unit { white-space: nowrap; color: #4a5263; }
  td.sym { white-space: nowrap; }
  tr.sub td { background: #f7f8fa; font-weight: 700; color: #1C2541; }
  tr { page-break-inside: avoid; }
  td.res-ok { background: #e3f3e7; color: #14532d; font-weight: 700; }
  td.res-fail { background: #fbe4e4; color: #8f1d1d; font-weight: 700; }
  td.res-none { color: #4a5263; }
  td.ref { color: #4a5263; font-size: 8pt; }
  .photo { color: #4a5263; font-size: 8.5pt; white-space: nowrap; }
  .frac { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; margin: 0 2px; font-size: 0.95em; }
  .frac > .num { border-bottom: 0.75pt solid currentColor; padding: 0 2px 1px; }
  .frac > .den { padding: 1px 2px 0; }
  ul.list { margin: 0; padding-left: 16px; }
  ul.list li { margin: 2px 0; }
  .doc-footer { margin-top: 16px; padding-top: 6px; border-top: 0.75pt solid #c9ced8; color: #4a5263; font-size: 8.5pt; }
  body.stamped .doc-footer { display: none; }
`;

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

/** Отчёт калькулятора (сопромат, единицы, площади, уклон): итог, исходные данные, ход расчёта. */
export function buildReportHtml(r: ReportData): string {
  const { calc } = r;

  const resultRows = calc.outputs
    .map(
      (o) =>
        `<tr><td>${escapeHtml(o.label)}</td><td class="num">${escapeHtml(formatNumber(r.values[o.key], o.digits ?? 3))}</td><td class="unit">${escapeHtml(o.unit ?? '')}</td></tr>`,
    )
    .join('');

  const inputRows = calc.fields
    .map((f) => {
      const photo = r.fromPhoto.includes(f.key) ? ` ${PHOTO_MARK}` : '';
      return `<tr><td>${escapeHtml(f.label)}${photo}</td><td class="num">${escapeHtml(inputValue(calc, f.key, r.inputs[f.key] ?? ''))}</td><td class="unit">${escapeHtml(f.kind === 'number' ? (f.unit ?? '') : '')}</td></tr>`;
    })
    .join('');

  const stepRows = r.steps
    .map(
      (s, i) =>
        `<tr><td class="num">${i + 1}</td><td>${escapeHtml(s.title)}</td><td>${formulaToHtml(s.formula)}</td><td>${formulaToHtml(s.substituted)}</td><td class="num">${escapeHtml(formatNumber(s.value, s.digits ?? 3))}</td><td class="unit">${escapeHtml(s.unit ?? '')}</td></tr>`,
    )
    .join('');

  const notes = calc.notes?.length
    ? `<h2>Пометки</h2><ul class="list">${calc.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`
    : '';

  const body = `${reportHeaderHtml({ title: calc.title, subtitle: 'Расчёт без норм', date: r.date, author: r.author })}

<h2>Итог</h2>
${calc.formula ? `<p class="lead">${escapeHtml(calc.formula)}</p>` : ''}
<table>
  <thead><tr><th>Величина</th><th class="num">Значение</th><th>Ед.</th></tr></thead>
  <tbody>${resultRows}</tbody>
</table>

<h2>Исходные данные</h2>
<table>
  <thead><tr><th>Параметр</th><th class="num">Значение</th><th>Ед.</th></tr></thead>
  <tbody>${inputRows}</tbody>
</table>

<h2>Ход расчёта</h2>
<table>
  <colgroup><col style="width:5%"><col style="width:20%"><col style="width:27%"><col style="width:27%"><col style="width:13%"><col style="width:8%"></colgroup>
  <thead><tr><th class="num">№</th><th>Что считаем</th><th>Формула</th><th>Подстановка</th><th class="num">Результат</th><th>Ед.</th></tr></thead>
  <tbody>${stepRows}</tbody>
</table>
${notes}`;

  return documentHtml({ title: reportFileName(calc, r.date), body });
}
