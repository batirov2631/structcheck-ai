/**
 * Текст из PDF (pdfjs-dist, без Word и без интернета). Строки собираем по признаку конца строки (hasEOL)
 * и по смене вертикальной позиции. Страница начинается с маркера «\f» — по нему потом видно номер страницы.
 */

import { readFileSync } from 'node:fs';

import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export async function extractPdfText(path) {
  const data = new Uint8Array(readFileSync(path));
  const task = getDocument({ data, useSystemFonts: false, verbosity: 0, isEvalSupported: false });
  const pdf = await task.promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    let text = '';
    let lastY = null;
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = item.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > 2 && !text.endsWith('\n')) text += '\n';
      text += item.str;
      if (item.hasEOL) text += '\n';
      lastY = y;
    }
    pages.push(text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim());
    page.cleanup();
  }
  const numPages = pdf.numPages;
  await task.destroy();
  return { pages: numPages, text: pages.map((t) => `\f${t}`).join('\n') };
}
