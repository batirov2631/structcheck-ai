/**
 * PDF из HTML (expo-print) и стандартное меню «Поделиться» iPhone (expo-sharing):
 * Файлы, Telegram, AirDrop, Почта. Оба модуля есть в Expo Go.
 * Файл получает понятное имя («Расчёт — Балка 23.11.2026.pdf») во временной папке.
 */

import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { printHtmlInBrowser } from './print-web';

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
  if (Platform.OS === 'web') return printHtmlInBrowser(html, fileName);
  try {
    if (!(await Sharing.isAvailableAsync())) {
      return { ok: false, message: 'На этом устройстве нельзя поделиться файлом.' };
    }
    const { uri } = await Print.printToFileAsync({ html, ...A4 });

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
