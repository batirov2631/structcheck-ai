/**
 * PDF-отчёт проверки стальной балки (HTML для expo-print). Оформление и шапка — как у отчётов калькуляторов.
 * Чистая функция — её проверяют тесты.
 */

import { escapeHtml, formatReportDate, LOGO_SVG, pad2, REPORT_DISCLAIMER, REPORT_STYLE } from '../report/html';
import type { SteelBeamInput, SteelBeamResult } from '../core/beam/steelBeam';
import type { Explanation } from './explain';
import { plainFormulas } from '../chat/plain-formulas';
import { BEAM_FIELDS, formWarnings, SECTION_FIELDS, type SteelForm } from './form';
import { checkRows, statusIcon, verdictText } from './summary';

export const STEEL_TITLE = 'Проверка стальной балки по СП РК EN 1993-1-1:2005/2011';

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

const EXTRA_STYLE = `
  .verdict { font-size: 14pt; font-weight: 700; margin: 6px 0 4px; }
  .verdict.ok { color: #15803d; } .verdict.fail { color: #b91c1c; } .verdict.unsupported { color: #b45309; }
  .ref { color: #64748b; font-size: 9.5pt; margin: 2px 0 0 28px; }
  .ai { border: 1.5px solid #6d4aff; border-radius: 8px; padding: 10px 12px; white-space: pre-wrap; }
  .ai-note { color: #5236d6; font-style: italic; font-size: 10.5pt; margin-top: 6px; }
  ul.sources { margin: 4px 0 0 18px; padding: 0; color: #334155; font-size: 10.5pt; }
  .step-text { margin: 4px 0 0 28px; }
  td.icon { width: 28px; font-size: 13pt; }
`;

/** Блок «Объяснение ИИ» и его источники; без объяснения — пусто. */
function explanationHtml(e: Explanation | null | undefined): string {
  if (!e) return '';
  const sources = e.sources.length
    ? `<p class="note"><b>Источники объяснения:</b></p><ul class="sources">${e.sources
        .map((s) => `<li>${escapeHtml(s.label)}${s.title ? ` — ${escapeHtml(s.title)}` : ''}</li>`)
        .join('')}</ul>`
    : '';
  return `<h2>Объяснение ИИ</h2>
<div class="ai">${escapeHtml(plainFormulas(e.answer))}</div>
<p class="ai-note">${escapeHtml(e.disclaimer)}</p>
${sources}`;
}

export function buildSteelReportHtml(r: SteelReportData): string {
  const date = formatReportDate(r.date);
  const time = `${pad2(r.date.getHours())}:${pad2(r.date.getMinutes())}`;
  const photo = (key: string) => (r.fromPhoto.includes(key) ? ' <span class="photo">📷 распознано по фото</span>' : '');

  const row = (label: string, value: string, unit: string, key?: string) =>
    `<tr><td>${escapeHtml(label)}${key ? photo(key) : ''}</td><td class="num">${escapeHtml(value)}</td><td>${escapeHtml(unit)}</td></tr>`;

  const inputRows = [
    row('Обозначение профиля', r.form.designation.trim() || '—', ''),
    row('Сталь', r.form.grade, ''),
    ...SECTION_FIELDS.map((f) => row(f.label, r.form.values[f.key] ?? '', f.unit ?? '', f.key)),
    ...BEAM_FIELDS.map((f) =>
      f.key === 'n'
        ? row(f.label, r.input.deflectionLimitN === null ? 'не задан' : `L/${r.form.values.n}`, '')
        : row(f.label, r.form.values[f.key] ?? '', f.unit ?? '', f.key),
    ),
  ].join('');

  const checks = checkRows(r.result)
    .map(
      (c) =>
        `<tr><td class="icon">${statusIcon(c.status)}</td><td>${escapeHtml(c.title)}</td><td>${escapeHtml(c.detail)}</td><td class="num">${c.percent === null ? '—' : `${c.percent} %`}</td></tr>`,
    )
    .join('');

  const reasons = [...r.result.reasons, ...formWarnings(r.input)]
    .map((x) => `<p class="note">⚠️ ${escapeHtml(x)}</p>`)
    .join('');

  const steps = r.result.steps
    .map(
      (s, i) => `<li>
        <div><span class="step-n">${i + 1}</span><span class="step-title">${escapeHtml(s.title)}</span></div>
        <div class="step-text">${escapeHtml(s.text)}</div>
        <div class="ref">${escapeHtml(s.ref)}</div>
      </li>`,
    )
    .join('');

  const notes = r.result.notes
    .filter((n) => n !== REPORT_DISCLAIMER)
    .map((n) => `<p class="note">• ${escapeHtml(n)}</p>`)
    .join('');

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light only">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(steelReportFileName(r.form.designation, r.date))}</title>
<style>${REPORT_STYLE}${EXTRA_STYLE}</style>
</head>
<body>
<header>
  ${LOGO_SVG}
  <div>
    <h1>StructCheck AI — проверка по нормам</h1>
    <div class="meta">${date}, ${time}${r.author ? ` · Выполнил: ${escapeHtml(r.author)}` : ''}</div>
  </div>
</header>

<p class="calc-title">${escapeHtml(STEEL_TITLE)}</p>
<p class="formula-line">Прокатный двутавр, шарнирная балка, равномерная нагрузка по всему пролёту</p>

<h2>Исходные данные</h2>
<table>
  <thead><tr><th>Величина</th><th style="text-align:right">Значение</th><th>Ед.</th></tr></thead>
  <tbody>${inputRows}</tbody>
</table>

<h2>Результат</h2>
<p class="verdict ${r.result.verdict}">${escapeHtml(verdictText(r.result))}</p>
${reasons}
<table class="result">
  <thead><tr><th></th><th>Проверка</th><th>Значения</th><th style="text-align:right">Использование</th></tr></thead>
  <tbody>${checks}</tbody>
</table>

${explanationHtml(r.explanation)}

<h2>Ход расчёта</h2>
<ol class="steps">${steps}</ol>

<h2>Пометки</h2>
${notes}

<div class="disclaimer">${REPORT_DISCLAIMER}</div>
<footer>Сформировано в приложении StructCheck AI · ${date}</footer>
</body>
</html>`;
}
