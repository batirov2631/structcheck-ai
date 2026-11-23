/**
 * Сборка PDF из готовых кусков (pdf-lib, чистый JavaScript — работает в Expo Go и в тестах на ноутбуке).
 * У каждого листа свой размер, поэтому в одном PDF могут быть вертикальные и альбомные листы.
 *  - лист с фото: JPEG (уже обрезанный и сжатый) кладём по раскладке из layout.ts;
 *  - листы с распознанным текстом: готовый PDF от expo-print (там есть кириллица), вклеиваем целиком;
 *  - номера страниц: только цифры, встроенный шрифт Helvetica.
 */

import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

import { NUMBER_FONT_PT, type PageLayout } from './layout';

export type PdfPart =
  /** jpeg — байты или base64 без префикса data:. */
  | { kind: 'photo'; jpeg: Uint8Array | string; layout: PageLayout }
  | { kind: 'text'; pdf: Uint8Array; number: PageLayout['number'] };

export async function assemblePdf(parts: readonly PdfPart[], options: { pageNumbers: boolean; title: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(options.title);
  doc.setCreator('StructCheck AI');
  doc.setProducer('StructCheck AI');
  const numbers: { page: ReturnType<typeof doc.addPage>; place: PageLayout['number'] }[] = [];

  for (const part of parts) {
    if (part.kind === 'photo') {
      const { layout } = part;
      const page = doc.addPage([layout.width, layout.height]);
      const image = await doc.embedJpg(part.jpeg);
      // В PDF ось Y идёт снизу вверх, в раскладке — сверху вниз.
      page.drawImage(image, {
        x: layout.image.x,
        y: layout.height - layout.image.y - layout.image.h,
        width: layout.image.w,
        height: layout.image.h,
      });
      numbers.push({ page, place: layout.number });
    } else {
      const src = await PDFDocument.load(part.pdf);
      const copied = await doc.copyPages(src, src.getPageIndices());
      for (const page of copied) {
        doc.addPage(page);
        numbers.push({ page, place: { ...part.number, centerX: page.getWidth() / 2 } });
      }
    }
  }

  if (options.pageNumbers) {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    numbers.forEach(({ page, place }, i) => {
      const label = String(i + 1);
      const w = font.widthOfTextAtSize(label, NUMBER_FONT_PT);
      const x = place.centerX - w / 2;
      if (place.plate) {
        page.drawRectangle({
          x: x - 4,
          y: place.bottom - 3,
          width: w + 8,
          height: NUMBER_FONT_PT + 5,
          color: rgb(1, 1, 1),
          opacity: 0.85,
        });
      }
      page.drawText(label, { x, y: place.bottom, size: NUMBER_FONT_PT, font, color: rgb(0.2, 0.2, 0.2) });
    });
  }

  return doc.save();
}
