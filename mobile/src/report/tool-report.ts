/**
 * PDF учебных инструментов школ («Координаты», «Лестница») в общем стиле отчётов:
 * шапка «Учебный расчёт по формуле», итог плашкой и карточками, исходные данные, таблицы,
 * ход расчёта по шагам, пометки. Предупреждение «Предварительный расчёт…» — в колонтитуле.
 */

import type { CalcStep } from '../calculators/formula';
import { boxHtml, documentHtml, escapeHtml, formatReportDate, reportHeaderHtml, statusSvg, stepsHtml } from './html';

/** Подпись в шапке: не «по нормам». */
export const TOOL_REPORT_SUBTITLE = 'Учебный расчёт по формуле';

export interface ToolTable {
  title: string;
  head: string[];
  /** Ячейки строк; первый столбец — текст, остальные — числа (выравнивание вправо). */
  rows: string[][];
}

export interface ToolReportData {
  /** «Расчёт лестницы». */
  title: string;
  /** Короткое имя для файла: «Лестница». */
  fileTitle: string;
  summary: { text: string; sub?: string; tone: 'info' | 'ok' | 'fail' };
  cards: { label: string; value: string; unit?: string; cap?: string }[];
  inputs: ToolTable;
  tables?: ToolTable[];
  steps: CalcStep[];
  notes?: string[];
  warnings?: string[];
  date: Date;
  author?: string;
}

function tableHtml(t: ToolTable): string {
  const e = escapeHtml;
  const head = t.head.map((h, i) => `<th${i > 0 ? ' class="num"' : ''}>${e(h)}</th>`).join('');
  const rows = t.rows
    .map((r) => `<tr>${r.map((c, i) => `<td${i > 0 ? ' class="num"' : ''}>${e(c)}</td>`).join('')}</tr>`)
    .join('');
  return `<table>
  <thead><tr>${head}</tr></thead>
  <tbody>${rows}</tbody>
</table>`;
}

export function buildToolReportHtml(r: ToolReportData): string {
  const e = escapeHtml;
  const cards = r.cards
    .map(
      (c) => `<div class="card">
  <div class="card-head"><b>${e(c.label)}</b></div>
  <div class="big info">${e(c.value)}${c.unit ? ` <small>${e(c.unit)}</small>` : ''}</div>${c.cap ? `\n  <div class="cap">${e(c.cap)}</div>` : ''}
</div>`,
    )
    .join('');
  const tables = (r.tables ?? []).map((t) => `<h2>${e(t.title)}</h2>\n${tableHtml(t)}`).join('\n');

  const body = `${reportHeaderHtml({ title: r.title, subtitle: TOOL_REPORT_SUBTITLE, date: r.date, author: r.author })}

<h2>Итог</h2>
<div class="banner ${r.summary.tone}">${statusSvg(r.summary.tone)}<span>${e(r.summary.text)}${r.summary.sub ? `<span class="sub">${e(r.summary.sub)}</span>` : ''}</span></div>
<div class="cards">${cards}</div>
${boxHtml('warn', 'Обратите внимание', r.warnings ?? [])}

<h2>${e(r.inputs.title)}</h2>
${tableHtml(r.inputs)}
${tables}

<h2>Ход расчёта</h2>
${stepsHtml(r.steps)}
${boxHtml('note', 'Пометки', r.notes ?? [])}`;

  return documentHtml({ title: toolReportFileName(r.fileTitle, r.date), body });
}

/** «Расчёт — Лестница 16.12.2026.pdf». */
export function toolReportFileName(fileTitle: string, date: Date): string {
  return `Расчёт — ${fileTitle} ${formatReportDate(date)}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
}
