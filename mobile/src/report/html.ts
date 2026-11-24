/**
 * PDF-отчёт о расчёте: HTML, из которого expo-print делает PDF.
 * Оформление всегда светлое (белый лист, тёмный текст) — независимо от темы приложения.
 * Чистые функции — их проверяют тесты (кириллица, экранирование, разделы, предупреждение).
 */

import { formatNumber, parseNumber } from '../calculators/engine';
import { isFraction, type CalcStep, type Formula } from '../calculators/formula';
import type { CalculatorDef } from '../calculators/types';

export const REPORT_DISCLAIMER = 'Предварительный расчёт, не заменяет проверку инженером.';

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

export const LOGO_SVG = `<svg width="40" height="40" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3B82F6"/><stop offset="1" stop-color="#1E3A8A"/></linearGradient></defs><rect x="2" y="2" width="60" height="60" rx="16" fill="url(#g)"/><rect x="16" y="15" width="28" height="6" rx="2" fill="#fff"/><rect x="27" y="20" width="6" height="24" rx="1.5" fill="#fff"/><rect x="16" y="43" width="28" height="6" rx="2" fill="#fff"/><circle cx="47" cy="47" r="11" fill="#F97316" stroke="#1E3A8A" stroke-width="2.5"/><path d="M41.8 47.3 L45.4 50.8 L52.3 43.6" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;

export const REPORT_STYLE = `
  :root { color-scheme: light only; }
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  html, body { background: #ffffff !important; color: #0f172a !important; }
  body { font-family: -apple-system, "Helvetica Neue", "Segoe UI", Arial, sans-serif; font-size: 12.5pt; line-height: 1.45; margin: 0; }
  header { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid #2563eb; padding-bottom: 10px; margin-bottom: 14px; }
  header h1 { font-size: 17pt; margin: 0; color: #1e3a8a; }
  .meta { color: #475569; font-size: 10.5pt; margin-top: 2px; }
  h2 { font-size: 13pt; color: #1e3a8a; margin: 18px 0 8px; }
  .calc-title { font-size: 14pt; font-weight: 600; margin: 0 0 4px; }
  .formula-line { color: #475569; font-size: 11pt; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
  th { background: #f1f5f9; font-size: 10.5pt; color: #334155; }
  td.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .photo { color: #c2410c; font-size: 9.5pt; white-space: nowrap; }
  ol.steps { padding-left: 0; list-style: none; margin: 0; }
  ol.steps li { padding: 8px 0; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid; }
  .step-title { font-weight: 600; }
  .step-n { display: inline-block; min-width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 11px; background: #2563eb; color: #fff; font-size: 10pt; margin-right: 6px; }
  .f { margin: 4px 0 0 28px; }
  .f.general { color: #475569; }
  .step-result { margin: 4px 0 0 28px; font-weight: 600; color: #1e3a8a; }
  .frac { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; margin: 0 3px; font-size: 0.95em; }
  .frac > .num { border-bottom: 1px solid currentColor; padding: 0 3px 1px; }
  .frac > .den { padding: 1px 3px 0; }
  .result td.num { font-weight: 700; font-size: 13pt; }
  .disclaimer { margin-top: 20px; padding: 10px 12px; border: 1.5px solid #f97316; border-radius: 8px; color: #9a3412; font-weight: 600; }
  .note { color: #475569; font-size: 10.5pt; margin: 4px 0; }
  footer { margin-top: 16px; color: #94a3b8; font-size: 9pt; }
`;

export function buildReportHtml(r: ReportData): string {
  const { calc } = r;
  const date = formatReportDate(r.date);
  const time = `${pad2(r.date.getHours())}:${pad2(r.date.getMinutes())}`;

  const inputRows = calc.fields
    .map((f) => {
      const photo = r.fromPhoto.includes(f.key) ? ' <span class="photo">📷 распознано по фото</span>' : '';
      return `<tr><td>${escapeHtml(f.label)}${photo}</td><td class="num">${escapeHtml(inputValue(calc, f.key, r.inputs[f.key] ?? ''))}</td><td>${escapeHtml(f.kind === 'number' ? (f.unit ?? '') : '')}</td></tr>`;
    })
    .join('');

  const stepItems = r.steps
    .map(
      (s, i) => `<li>
        <div><span class="step-n">${i + 1}</span><span class="step-title">${escapeHtml(s.title)}</span></div>
        <div class="f general">${formulaToHtml(s.formula)}</div>
        <div class="f">${formulaToHtml(s.substituted)}</div>
        <div class="step-result">= ${escapeHtml(formatNumber(s.value, s.digits ?? 3))}${s.unit ? ` ${escapeHtml(s.unit)}` : ''}</div>
      </li>`,
    )
    .join('');

  const resultRows = calc.outputs
    .map(
      (o) =>
        `<tr><td>${escapeHtml(o.label)}</td><td class="num">${escapeHtml(formatNumber(r.values[o.key], o.digits ?? 3))}</td><td>${escapeHtml(o.unit ?? '')}</td></tr>`,
    )
    .join('');

  const notes = (calc.notes ?? []).map((n) => `<p class="note">${escapeHtml(n)}</p>`).join('');

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light only">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(reportFileName(calc, r.date))}</title>
<style>${REPORT_STYLE}</style>
</head>
<body>
<header>
  ${LOGO_SVG}
  <div>
    <h1>StructCheck AI — расчёт</h1>
    <div class="meta">${date}, ${time}${r.author ? ` · Выполнил: ${escapeHtml(r.author)}` : ''}</div>
  </div>
</header>

<p class="calc-title">${escapeHtml(calc.title)}</p>
${calc.formula ? `<p class="formula-line">${escapeHtml(calc.formula)}</p>` : ''}

<h2>Исходные данные</h2>
<table>
  <thead><tr><th>Величина</th><th style="text-align:right">Значение</th><th>Ед.</th></tr></thead>
  <tbody>${inputRows}</tbody>
</table>

<h2>Ход расчёта</h2>
<ol class="steps">${stepItems}</ol>

<h2>Результат</h2>
<table class="result">
  <tbody>${resultRows}</tbody>
</table>
${notes}

<div class="disclaimer">${REPORT_DISCLAIMER}</div>
<footer>Сформировано в приложении StructCheck AI · ${date}</footer>
</body>
</html>`;
}
