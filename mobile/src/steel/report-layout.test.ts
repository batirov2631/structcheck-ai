import { describe, expect, it } from 'vitest';
import { checkSteelBeam } from '../core/beam/steelBeam';
import { DEMO_EXAMPLES, parseSteelForm } from './form';
import { allRefs, buildSteelReportHtml, cardCaption, reportVerdict, shortRef, splitStepText, summaryRows } from './report';

function demo(id: string) {
  const ex = DEMO_EXAMPLES.find((d) => d.id === id)!;
  const p = parseSteelForm(ex.form);
  if (!p.ok) throw new Error('форма');
  return { form: ex.form, input: p.input, result: checkSteelBeam(p.input) };
}

describe('расчётная записка по балке', () => {
  it('пример 1: итог 91 / 26 / 80, всё проходит', () => {
    const { input, result } = demo('demo-pass');
    expect(reportVerdict(result)).toBe('Балка проходит проверку');
    expect(summaryRows(result, input).map((r) => [r.title, r.acting, r.resistance, r.percent, r.result])).toEqual([
      ['Изгиб', 'MEd = 135,0 кН·м', 'Mc,Rd = 147,6 кН·м', 91, 'проходит'],
      ['Срез', 'VEd = 90,0 кН', 'Vpl,Rd = 348,3 кН', 26, 'проходит'],
      ['Прогиб', 'w = 19,23 мм', 'wlim = 24,00 мм (L/250)', 80, 'проходит'],
    ]);
  });

  it('пример 2: 110 / 31 / 104, изгиб и прогиб не проходят', () => {
    const { input, result } = demo('demo-fail');
    expect(reportVerdict(result)).toBe('Балка не проходит проверку');
    expect(summaryRows(result, input).map((r) => [r.percent, r.status])).toEqual([
      [110, 'fail'],
      [31, 'ok'],
      [104, 'fail'],
    ]);
  });

  it('пример 3: предупреждение про Wpl и Wel — в разделе «Предупреждения»', () => {
    const d = demo('demo-swap');
    const html = buildSteelReportHtml({ ...d, fromPhoto: [], date: new Date(2026, 11, 15) });
    expect(html).toContain('<div class="box warn"><h3>Предупреждения</h3>');
    expect(html).toContain('похоже, перепутаны Wpl и Wel');
  });

  it('ход расчёта: каждая часть текста шага попадает в «Формулу» или «Результат», числа не теряются', () => {
    for (const id of ['demo-pass', 'demo-fail', 'demo-swap']) {
      for (const step of demo(id).result.steps) {
        const lines = splitStepText(step.text);
        const joined = lines.map((l) => `${l.formula} ${l.result}`).join(' ');
        for (const n of step.text.match(/\d+(,\d+)?/g) ?? []) expect(joined).toContain(n);
        for (const l of lines) expect(l.result).not.toBe('');
      }
    }
    expect(splitStepText('MEd = q·L²/8 = 30,0·6,00²/8 = 135,0 кН·м; VEd = q·L/2 = 90,0 кН')).toEqual([
      { formula: 'MEd = q·L²/8 = 30,0·6,00²/8', result: 'MEd = 135,0 кН·м' },
      { formula: 'VEd = q·L/2', result: 'VEd = 90,0 кН' },
    ]);
    expect(splitStepText('hw/tw = 39,24 ≤ 72ε/η = 72,00 → проверка не требуется')).toEqual([
      { formula: 'hw/tw = 39,24 ≤ 72ε/η = 72,00', result: 'проверка не требуется' },
    ]);
  });

  it('ссылки: в шаге — коротко, без страниц; полные (со страницами) — в «Нормативных ссылках», без повторов', () => {
    const ref = 'СП РК EN 1993-1-1:2005/2011, п. 6.2.5, формулы (6.12)–(6.14), стр. 51 (PDF 63); НТП РК 03-01-1.1-2011, п. 9.2, пример 28, стр. 185 (PDF 191)';
    expect(shortRef(ref)).toBe('СП РК EN 1993-1-1, п. 6.2.5, формулы (6.12)–(6.14); НТП РК 03-01-1.1-2011, п. 9.2, пример 28');
    expect(allRefs([ref, 'СП РК EN 1993-1-1:2005/2011, п. 6.2.5, формулы (6.12)–(6.14), стр. 51 (PDF 63)'])).toEqual([
      'СП РК EN 1993-1-1:2005/2011, п. 6.2.5, формулы (6.12)–(6.14), стр. 51 (PDF 63)',
      'НТП РК 03-01-1.1-2011, п. 9.2, пример 28, стр. 185 (PDF 191)',
    ]);
    // Все полные ссылки шагов попадают в отчёт.
    const d = demo('demo-pass');
    const html = buildSteelReportHtml({ ...d, fromPhoto: [], date: new Date(2026, 11, 15) });
    for (const x of allRefs(d.result.steps.map((s) => s.ref))) expect(html).toContain(x.replace(/&/g, '&amp;'));
  });

  it('карточки итога: «MEd = 135,0 из Mc,Rd = 147,6 кН·м»', () => {
    const { input, result } = demo('demo-pass');
    expect(cardCaption('bending', result, input)).toBe('MEd = 135,0 из Mc,Rd = 147,6 кН·м');
    expect(cardCaption('shear', result, input)).toBe('VEd = 90,0 из Vpl,Rd = 348,3 кН');
    expect(cardCaption('deflection', result, input)).toBe('w = 19,23 из wlim = 24,00 мм (L/250)');
  });

  it('итог плашкой и карточками; цвета печатаются (print-color-adjust); без эмодзи', () => {
    const html = buildSteelReportHtml({ ...demo('demo-fail'), fromPhoto: [], date: new Date(2026, 11, 15) });
    expect(html).toContain('<div class="banner fail">');
    expect(html).toContain('Балка не проходит проверку');
    expect(html).toContain('<div class="big fail">110<small> %</small></div>');
    expect(html).toContain('<i class="fail" style="width:100%"></i>');
    expect(html).toContain('<i class="ok" style="width:31%"></i>');
    expect(html).toContain('-webkit-print-color-adjust: exact');
    expect(html).toContain('<h2>Расчётная схема</h2>');
    expect(html).toContain('qEd = 36 кН/м');
    expect(html).toContain('L = 6 м');
    expect(html).not.toMatch(/[✅❌⚠️📷]/u);
  });
});
