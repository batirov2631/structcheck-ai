/**
 * Нижний колонтитул на каждой странице готового PDF: слева предупреждение, справа «стр. N из M».
 * HTML→PDF на iPhone (expo-print) не умеет колонтитулы и номера страниц, поэтому дорисовываем их
 * в готовый файл (pdf-lib). Кириллице нужен встроенный шрифт — Manrope (тот же, что в тексте отчёта).
 * Чистая функция: байты PDF и шрифта на входе, байты PDF на выходе — её проверяют тесты.
 */

import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';

/** 1 мм в точках PDF. */
const MM = 72 / 25.4;
const FONT_PT = 7.5;
const GREY = rgb(0.29, 0.32, 0.39);

export async function stampFooter(
  pdf: Uint8Array,
  fontBytes: Uint8Array,
  text: string,
  options: { marginMm: number } = { marginMm: 20 },
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  const pages = doc.getPages();
  const total = pages.length;
  const side = options.marginMm * MM;
  pages.forEach((page, i) => {
    const { width } = page.getSize();
    // Колонтитул — посередине нижнего поля (поле 20 мм → строка на высоте ~10 мм от края листа).
    const y = (options.marginMm / 2) * MM;
    const lineY = y + FONT_PT + 3;
    page.drawLine({ start: { x: side, y: lineY }, end: { x: width - side, y: lineY }, thickness: 0.5, color: rgb(0.79, 0.81, 0.85) });
    page.drawText(text, { x: side, y, size: FONT_PT, font, color: GREY });
    const label = `стр. ${i + 1} из ${total}`;
    page.drawText(label, { x: width - side - font.widthOfTextAtSize(label, FONT_PT), y, size: FONT_PT, font, color: GREY });
  });
  return doc.save();
}
