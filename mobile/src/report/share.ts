/**
 * PDF из HTML (expo-print) и стандартное меню «Поделиться» iPhone (expo-sharing):
 * Файлы, Telegram, AirDrop, Почта. Оба модуля есть в Expo Go.
 * Файл получает понятное имя («Расчёт — Балка 23.11.2026.pdf») во временной папке.
 * Как создаётся PDF и запасные пути (без колонтитула, системный шрифт) — pdf-pipeline.ts.
 * Ошибка — понятное сообщение и подробность (этап + текст ошибки) в лог и в «Подробнее».
 */

import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { withReportFonts } from './font-face';
import { loadReportFonts } from './fonts';
import { REPORT_FOOTER_TEXT, REPORT_MARGIN_MM } from './html';
import { errorText, makeReportPdf, PdfError, pdfErrorMessage, type PdfStage } from './pdf-pipeline';
import { stampFooter } from './pdf-footer';
import { printHtmlInBrowser } from './print-web';

const MARGIN_PT = (REPORT_MARGIN_MM * 72) / 25.4;
/** A4 в точках (1/72 дюйма). */
const A4 = { width: 595, height: 842 };

export type SharePdfResult = { ok: true; bytes: number | null } | { ok: false; message: string; detail?: string };

/** Подробность — в лог (терминал npm run dev, строки [app]). */
export function logPdfProblem(stage: PdfStage | string, error: unknown): void {
  console.warn(`[PDF] ${stage}: ${errorText(error)}`);
}

function failure(stage: PdfStage, error: unknown): { ok: false; message: string; detail: string } {
  logPdfProblem(stage, error);
  return { ok: false, message: pdfErrorMessage(stage), detail: `${stage}: ${errorText(error)}` };
}

/** Поделиться уже готовым PDF-файлом (например, собранным pdf-lib в «Фото в PDF»). */
export async function sharePdfFile(uri: string): Promise<{ ok: true } | { ok: false; message: string; detail?: string }> {
  try {
    if (!(await Sharing.isAvailableAsync())) return failure('unavailable', 'Sharing.isAvailableAsync() = false');
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Поделиться PDF' });
    return { ok: true };
  } catch (e) {
    return failure('share', e);
  }
}

export async function sharePdf(html: string, fileName: string): Promise<SharePdfResult> {
  // Веб-версия: окно печати браузера → «Сохранить как PDF» (expo-print печатал бы всю страницу).
  if (Platform.OS === 'web') {
    const fonts = await loadReportFonts().catch(() => null);
    return printHtmlInBrowser(fonts ? withReportFonts(html, fonts) : html, fileName);
  }

  try {
    if (!(await Sharing.isAvailableAsync())) return failure('unavailable', 'Sharing.isAvailableAsync() = false');
  } catch (e) {
    return failure('unavailable', e);
  }

  const margins = { left: MARGIN_PT, right: MARGIN_PT, top: MARGIN_PT, bottom: MARGIN_PT };
  let made;
  try {
    made = await makeReportPdf(html, {
      loadFonts: loadReportFonts,
      print: async (h) => (await Print.printToFileAsync({ html: h, ...A4, margins })).uri,
      readBytes: (uri) => new File(uri).bytes(),
      writeBytes: (uri, bytes) => new File(uri).write(bytes),
      stamp: (pdf, font) => stampFooter(pdf, font, REPORT_FOOTER_TEXT, { marginMm: REPORT_MARGIN_MM }),
      log: logPdfProblem,
    });
  } catch (e) {
    return e instanceof PdfError ? failure(e.stage, e.cause) : failure('print', e);
  }

  // Переименовываем: printToFileAsync даёт случайное имя. Не вышло — отправим со случайным.
  let shareUri = made.uri;
  let bytes: number | null = null;
  try {
    const target = new File(Paths.cache, fileName);
    if (target.exists) target.delete();
    const printed = new File(made.uri);
    await printed.move(target); // в SDK 58 move и write асинхронные — ждём
    shareUri = printed.uri;
    bytes = printed.size;
  } catch (e) {
    logPdfProblem('rename', e);
  }

  try {
    await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Поделиться PDF' });
    return { ok: true, bytes };
  } catch (e) {
    return failure('share', e);
  }
}
