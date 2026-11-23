import { describe, expect, it } from 'vitest';
import { beam } from '../calculators/beam';
import { runCalculator } from '../calculators/engine';
import { frac } from '../calculators/formula';
import { slope } from '../calculators/slope';
import type { CalculatorDef } from '../calculators/types';
import { buildReportHtml, escapeHtml, formulaToHtml, REPORT_DISCLAIMER, reportFileName, type ReportData } from './html';

const DATE = new Date(2026, 10, 23, 14, 5);

function beamReport(over: Partial<ReportData> = {}): string {
  const inputs = { q: '9,80665', L: '6', E: '200000', I: '10000' };
  const r = runCalculator(beam, inputs);
  return buildReportHtml({
    calc: beam,
    inputs,
    fromPhoto: ['q', 'L'],
    values: r.values!,
    steps: r.steps!,
    date: DATE,
    author: 'Иванов И. И. · РПЗС · 2 курс',
    ...over,
  });
}

describe('PDF-отчёт', () => {
  const html = beamReport();

  it('заголовок, дата, название расчёта, автор — по-русски', () => {
    expect(html).toContain('<html lang="ru">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('StructCheck AI — расчёт');
    expect(html).toContain('23.11.2026, 14:05');
    expect(html).toContain('Балка: момент, поперечная сила, прогиб');
    expect(html).toContain('Выполнил: Иванов И. И. · РПЗС · 2 курс');
  });

  it('исходные данные таблицей, поля с фото помечены', () => {
    expect(html).toContain('<h2>Исходные данные</h2>');
    expect(html).toContain('Нагрузка q <span class="photo">📷 распознано по фото</span>');
    expect(html).toContain('Пролёт L <span class="photo">📷 распознано по фото</span>');
    expect(html).not.toContain('Модуль упругости E <span class="photo">');
    expect(html).toContain('<td class="num">200 000</td>');
  });

  it('ход расчёта с дробями «этажом», результат, предупреждение', () => {
    expect(html).toContain('<h2>Ход расчёта</h2>');
    expect(html).toContain('<span class="frac"><span class="num">q · L²</span><span class="den">8</span></span>');
    expect(html).toContain('<h2>Результат</h2>');
    expect(html).toContain(REPORT_DISCLAIMER);
    expect(REPORT_DISCLAIMER).toBe('Предварительный расчёт, не заменяет проверку инженером.');
  });

  it('оформление всегда светлое: белый фон, без тёмной темы', () => {
    expect(html).toContain('<meta name="color-scheme" content="light only">');
    expect(html).toContain('background: #ffffff !important');
    expect(html).not.toContain('prefers-color-scheme');
  });

  it('без ФИО — строки «Выполнил» нет', () => {
    expect(beamReport({ author: undefined })).not.toContain('Выполнил');
  });

  it('выбор в форме (уклон: «в чём задан») — подписью, а не кодом', () => {
    const inputs = { value: '10', from: 'percent' };
    const r = runCalculator(slope, inputs);
    const h = buildReportHtml({ calc: slope, inputs, fromPhoto: [], values: r.values!, steps: r.steps!, date: DATE });
    expect(h).toContain('<td class="num">%</td>');
  });

  it('спецсимволы в названиях и ФИО экранируются — разметка не ломается', () => {
    const evil = { ...beam, title: 'Балка <b>& «кавычки»' } as CalculatorDef;
    const h = beamReport({ calc: evil, author: '<script>alert(1)</script>' });
    expect(h).toContain('Балка &lt;b&gt;&amp; «кавычки»');
    expect(h).not.toContain('<script>');
    expect(escapeHtml(`"'`)).toBe('&quot;&#39;');
    expect(formulaToHtml(['a < ', frac('b', 'c')])).toBe(
      'a &lt; <span class="frac"><span class="num">b</span><span class="den">c</span></span>',
    );
  });

  it('имя файла понятное и без запрещённых символов', () => {
    expect(reportFileName(beam, DATE)).toBe('Расчёт — Балка 23.11.2026.pdf');
    expect(reportFileName(slope, DATE)).toBe('Расчёт — Уклон 23.11.2026.pdf');
    expect(reportFileName({ ...beam, title: 'A/B: x' } as CalculatorDef, DATE)).toBe('Расчёт — A-B 23.11.2026.pdf');
  });
});
