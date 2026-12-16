import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { documentHtml, PAGE_RULE, PAGE_RULE_NO_MARGIN, REPORT_DISCLAIMER, REPORT_FOOTER_TEXT } from './html';
import { stampFooter } from './pdf-footer';
import { makeReportPdf, PdfError, pdfErrorMessage, type ReportPdfDeps } from './pdf-pipeline';

const FONT = new Uint8Array(readFileSync(require.resolve('@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf')));
const FONTS = { regular: FONT, bold: FONT };
const HTML = documentHtml({ title: 'Балка', body: '<h1>Расчёт балки</h1>' });

async function blankPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  doc.addPage([595, 842]);
  return doc.save();
}

/** Поддельный iPhone: «печать» сохраняет HTML и кладёт PDF в память. */
function fakeDeps(over: Partial<ReportPdfDeps> = {}) {
  const files = new Map<string, Uint8Array>();
  const printed: string[] = [];
  const logged: string[] = [];
  const deps: ReportPdfDeps = {
    loadFonts: async () => FONTS,
    print: async (html) => {
      printed.push(html);
      const uri = `file:///cache/Print/${printed.length}.pdf`;
      files.set(uri, await blankPdf());
      return uri;
    },
    readBytes: async (uri) => files.get(uri)!,
    writeBytes: async (uri, bytes) => void files.set(uri, bytes),
    stamp: (pdf, font) => stampFooter(pdf, font, REPORT_FOOTER_TEXT, { marginMm: 20 }),
    log: (stage) => void logged.push(stage),
    ...over,
  };
  return { deps, files, printed, logged };
}

const fast = { fonts: 50, print: 1000, footer: 1000 };

describe('PDF-отчёт создаётся всегда (запасные пути)', () => {
  it('всё работает: Manrope и колонтитул на каждой странице', async () => {
    const f = fakeDeps();
    const r = await makeReportPdf(HTML, f.deps, fast);
    expect(r).toMatchObject({ footer: true, font: 'manrope', problems: [] });
    expect(f.printed).toHaveLength(1);
    expect(f.printed[0]).toContain('<body class="stamped">');
    expect(f.printed[0]).toContain('font-family: Manrope');
    expect(f.printed[0]).toContain(PAGE_RULE_NO_MARGIN);
    expect(f.printed[0]).not.toContain(PAGE_RULE);
    // В файл записан PDF с колонтитулом (он больше пустого).
    expect(f.files.get(r.uri)!.length).toBeGreaterThan((await blankPdf()).length);
  });

  it('шрифт не загрузился — PDF системным шрифтом, без колонтитула, предупреждение в конце документа', async () => {
    const f = fakeDeps({ loadFonts: async () => Promise.reject(new Error('asset download failed')) });
    const r = await makeReportPdf(HTML, f.deps, fast);
    expect(r).toMatchObject({ footer: false, font: 'system' });
    expect(r.problems[0]).toBe('fonts: asset download failed');
    expect(f.logged).toEqual(['fonts']);
    expect(f.printed).toHaveLength(1);
    const html = f.printed[0];
    expect(html).not.toContain('font-family: Manrope;');
    expect(html).not.toContain('class="stamped"');
    expect(html).toContain(`<div class="doc-footer">${REPORT_FOOTER_TEXT}. ${REPORT_DISCLAIMER}</div>`);
    expect(f.files.has(r.uri)).toBe(true);
  });

  it('загрузка шрифта зависла — не ждём вечно, PDF системным шрифтом', async () => {
    const f = fakeDeps({ loadFonts: () => new Promise(() => {}) });
    const r = await makeReportPdf(HTML, f.deps, fast);
    expect(r.font).toBe('system');
    expect(r.problems[0]).toMatch(/^fonts: нет ответа/);
  });

  it('колонтитул не дорисовался (fontkit) — PDF с Manrope без колонтитула, предупреждение в конце', async () => {
    const f = fakeDeps({ stamp: async () => Promise.reject(new Error('fontkit: unsupported')) });
    const r = await makeReportPdf(HTML, f.deps, fast);
    expect(r).toMatchObject({ footer: false, font: 'manrope' });
    expect(f.logged).toEqual(['footer']);
    expect(f.printed).toHaveLength(2);
    expect(f.printed[1]).not.toContain('class="stamped"');
    expect(f.printed[1]).toContain('class="doc-footer"');
  });

  it('запись файла с колонтитулом не удалась — тоже PDF без колонтитула', async () => {
    const f = fakeDeps({ writeBytes: async () => Promise.reject(new Error('no write access')) });
    const r = await makeReportPdf(HTML, f.deps, fast);
    expect(r).toMatchObject({ footer: false, font: 'manrope' });
  });

  it('HTML со шрифтом не печатается — печатаем без шрифта', async () => {
    const base = fakeDeps();
    const f = fakeDeps({
      print: (html) => (html.includes('font-family: Manrope;') ? Promise.reject(new Error('WebView: too large')) : base.deps.print(html)),
    });
    const r = await makeReportPdf(HTML, f.deps, fast);
    expect(r).toMatchObject({ footer: false, font: 'system' });
    expect(f.logged).toEqual(['footer', 'print-font']);
  });

  it('печать не работает совсем — понятная ошибка с этапом, а не молчание', async () => {
    const f = fakeDeps({ print: async () => Promise.reject(new Error('printToFileAsync failed')) });
    const err = await makeReportPdf(HTML, f.deps, fast).catch((e) => e);
    expect(err).toBeInstanceOf(PdfError);
    expect(err.stage).toBe('print');
    expect(err.message).toBe('print: printToFileAsync failed');
    expect(pdfErrorMessage('print')).toMatch(/^Не удалось создать PDF/);
    expect(pdfErrorMessage('share')).toMatch(/«Поделиться» не открылось/);
  });
});
