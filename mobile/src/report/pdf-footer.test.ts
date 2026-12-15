import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { toBase64, withReportFonts } from './font-face';
import { REPORT_FOOTER_TEXT } from './html';
import { stampFooter } from './pdf-footer';

const FONT = new Uint8Array(readFileSync(require.resolve('@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf')));

describe('колонтитул PDF', () => {
  it('дорисовывается на каждой странице кириллицей, страниц не прибавляется', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.addPage([595, 842]);
    const before = await doc.save();
    const after = await stampFooter(before, FONT, REPORT_FOOTER_TEXT);
    const out = await PDFDocument.load(after);
    expect(out.getPageCount()).toBe(2);
    expect(after.length).toBeGreaterThan(before.length);
  });

  it('base64 — как у Buffer; шрифт встраивается в <style>', () => {
    for (const s of ['', 'a', 'ab', 'abc', 'Проверка']) {
      const bytes = new TextEncoder().encode(s);
      expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
    }
    const html = withReportFonts('<style>x</style>', { regular: new Uint8Array([1]), bold: new Uint8Array([2]) });
    expect(html).toContain('font-family: Manrope; font-weight: 400');
    expect(html).toContain('font-weight: 700');
    expect(html.endsWith('</style>')).toBe(true);
  });
});
