/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { assemblePdf } from './assemble';
import { DEFAULT_PDF_SETTINGS, layoutPage, sheetSizePt, textPageNumber } from './layout';

const wide = new Uint8Array(readFileSync(join(__dirname, '__fixtures__', 'wide.jpg'))); // 80 × 60

async function textPdf(pages: number): Promise<Uint8Array> {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage([595.28, 841.89]);
  return d.save();
}

describe('сборка PDF (pdf-lib)', () => {
  it('в одном PDF — альбомный и вертикальный листы, A4 и A3', async () => {
    const s = { ...DEFAULT_PDF_SETTINGS, orientation: 'auto' as const };
    const bytes = await assemblePdf(
      [
        { kind: 'photo', jpeg: wide, layout: layoutPage(s, 'auto', 80, 60) }, // широкое → альбомный
        { kind: 'photo', jpeg: wide, layout: layoutPage(s, 'portrait', 80, 60) }, // вручную вертикальный
        { kind: 'photo', jpeg: wide, layout: layoutPage({ ...s, sheet: 'A3' }, 'auto', 80, 60) },
      ],
      { pageNumbers: false, title: 'Скан' },
    );
    const doc = await PDFDocument.load(bytes);
    const sizes = doc.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]);
    const a4 = sheetSizePt('A4', 'portrait');
    const a3 = sheetSizePt('A3', 'landscape');
    expect(sizes).toEqual([
      [Math.round(a4.height), Math.round(a4.width)],
      [Math.round(a4.width), Math.round(a4.height)],
      [Math.round(a3.width), Math.round(a3.height)],
    ]);
    expect(doc.getTitle()).toBe('Скан');
  });

  it('листы с текстом вклеиваются после своего фото, все страницы на месте', async () => {
    const s = DEFAULT_PDF_SETTINGS;
    const bytes = await assemblePdf(
      [
        { kind: 'photo', jpeg: wide, layout: layoutPage(s, 'auto', 80, 60) },
        { kind: 'text', pdf: await textPdf(2), number: textPageNumber('A4') },
        { kind: 'photo', jpeg: wide, layout: layoutPage(s, 'auto', 80, 60) },
      ],
      { pageNumbers: true, title: 'Скан' },
    );
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(4);
    expect(doc.getPage(0).getWidth()).toBeGreaterThan(doc.getPage(0).getHeight()); // фото — альбомный
    expect(doc.getPage(1).getWidth()).toBeLessThan(doc.getPage(1).getHeight()); // текст — вертикальный
  });

  it('фото можно передать base64-строкой (как отдаёт expo-image-manipulator)', async () => {
    const b64 = Buffer.from(wide).toString('base64');
    const bytes = await assemblePdf([{ kind: 'photo', jpeg: b64, layout: layoutPage(DEFAULT_PDF_SETTINGS, 'auto', 80, 60) }], {
      pageNumbers: true,
      title: 'x',
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
