/**
 * PDF из HTML (expo-print) и стандартное меню «Поделиться» iPhone (expo-sharing):
 * Файлы, Telegram, AirDrop, Почта. Оба модуля есть в Expo Go.
 * Файл получает понятное имя («Расчёт — Балка 23.11.2026.pdf») во временной папке.
 * Отчёт — шрифтом Manrope; на iPhone поля 20 мм задаёт expo-print, а колонтитул
 * «Предварительный расчёт… · стр. N из M» дорисовывается в готовый PDF (pdf-footer.ts).
 * Не вышло (нет шрифта, ошибка pdf-lib) — PDF без колонтитула, предупреждение остаётся в конце документа.
 */

import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { withReportFonts } from './font-face';
import { loadReportFonts, type ReportFonts } from './fonts';
import { PAGE_RULE, PAGE_RULE_NO_MARGIN, REPORT_FOOTER_TEXT, REPORT_MARGIN_MM } from './html';
import { stampFooter } from './pdf-footer';
import { printHtmlInBrowser } from './print-web';

const MARGIN_PT = (REPORT_MARGIN_MM * 72) / 25.4;

async function fontsOrNull(): Promise<ReportFonts | null> {
  try {
    return await loadReportFonts();
  } catch {
    return null;
  }
}

/** PDF отчёта на iPhone: поля 20 мм, шрифт, колонтитул на каждой странице. Возвращает адрес файла. */
async function printReport(html: string): Promise<string> {
  const fonts = await fontsOrNull();
  const base = html.replace(PAGE_RULE, PAGE_RULE_NO_MARGIN);
  const margins = { left: MARGIN_PT, right: MARGIN_PT, top: MARGIN_PT, bottom: MARGIN_PT };
  if (fonts) {
    try {
      const stampedHtml = withReportFonts(base, fonts).replace('<body>', '<body class="stamped">');
      const { uri } = await Print.printToFileAsync({ html: stampedHtml, ...A4, margins });
      const file = new File(uri);
      const stamped = await stampFooter(await file.bytes(), fonts.regular, REPORT_FOOTER_TEXT, { marginMm: REPORT_MARGIN_MM });
      file.write(stamped);
      return file.uri;
    } catch {
      // Колонтитул не получился — ниже PDF без него, предупреждение остаётся в конце документа.
    }
  }
  const { uri } = await Print.printToFileAsync({ html: fonts ? withReportFonts(base, fonts) : base, ...A4, margins });
  return uri;
}

/** A4 в точках (1/72 дюйма). */
const A4 = { width: 595, height: 842 };

export type SharePdfResult = { ok: true; bytes: number | null } | { ok: false; message: string };

/** Поделиться уже готовым PDF-файлом (например, собранным pdf-lib в «Фото в PDF»). */
export async function sharePdfFile(uri: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    if (!(await Sharing.isAvailableAsync())) {
      return { ok: false, message: 'На этом устройстве нельзя поделиться файлом.' };
    }
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Поделиться PDF' });
    return { ok: true };
  } catch {
    return { ok: false, message: 'Не удалось открыть меню «Поделиться». Попробуйте ещё раз.' };
  }
}

export async function sharePdf(html: string, fileName: string): Promise<SharePdfResult> {
  // Веб-версия: окно печати браузера → «Сохранить как PDF» (expo-print печатал бы всю страницу).
  if (Platform.OS === 'web') {
    const fonts = await fontsOrNull();
    return printHtmlInBrowser(fonts ? withReportFonts(html, fonts) : html, fileName);
  }
  try {
    if (!(await Sharing.isAvailableAsync())) {
      return { ok: false, message: 'На этом устройстве нельзя поделиться файлом.' };
    }
    const uri = await printReport(html);

    // Переименовываем: printToFileAsync даёт случайное имя.
    let shareUri = uri;
    let bytes: number | null = null;
    try {
      const target = new File(Paths.cache, fileName);
      if (target.exists) target.delete();
      const printed = new File(uri);
      await printed.move(target);
      shareUri = printed.uri;
      bytes = printed.size;
    } catch {
      // Не получилось переименовать — отправим со случайным именем, это не страшно.
    }

    await Sharing.shareAsync(shareUri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Поделиться PDF',
    });
    return { ok: true, bytes };
  } catch {
    return { ok: false, message: 'Не удалось создать PDF. Попробуйте ещё раз.' };
  }
}
