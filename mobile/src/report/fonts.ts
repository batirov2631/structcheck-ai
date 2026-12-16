/**
 * Шрифт PDF-отчётов — Manrope (обычный и жирный): один шрифт и в тексте отчёта, и в колонтитуле.
 * Файлы шрифта — из пакета @expo-google-fonts/manrope (уже в проекте), читаются один раз и кэшируются.
 * В HTML шрифт встраивается через @font-face (data:), в колонтитул — байтами (pdf-lib).
 */

import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import type { ReportFonts } from './font-face';
import { PDF_TIMEOUTS, withTimeout } from './pdf-pipeline';

export type { ReportFonts };

let cache: Promise<ReportFonts> | null = null;

async function readAsset(module: number): Promise<Uint8Array> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (Platform.OS === 'web') return new Uint8Array(await (await fetch(uri)).arrayBuffer());
  return new File(uri).bytes();
}

export function loadReportFonts(): Promise<ReportFonts> {
  // Ограничение по времени: зависшая загрузка (ноутбук с Metro недоступен) не должна застрять в кэше навсегда.
  cache ??= withTimeout(
    Promise.all([
      readAsset(require('@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf')),
      readAsset(require('@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf')),
    ]),
    PDF_TIMEOUTS.fonts,
  )
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}
