/**
 * Веб-версия: «Фото в PDF» скрыт (страницы хранятся файлами на телефоне, фильтр «Документ» — Skia).
 * Эта заглушка заменяет process.ts в браузере (Metro берёт *.web.ts), чтобы Skia и expo-file-system
 * не попадали в веб-сборку и не могли уронить приложение при запуске. Экран /scan в вебе показывает пояснение.
 */

import type { PdfSettings } from './layout';
import type { ScanPage } from './pages';

export type PickPagesResult =
  | { ok: true; pages: ScanPage[] }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

const UNAVAILABLE = '«Фото в PDF» работает только в приложении на телефоне (Expo Go).';

export async function pickPages(_source: 'camera' | 'library', _freeSlots: number): Promise<PickPagesResult> {
  return { ok: false, cancelled: false, message: UNAVAILABLE };
}
export async function renderPage(_page: ScanPage): Promise<ScanPage> {
  throw new Error(UNAVAILABLE);
}
export async function renderRotatedOnly(_page: ScanPage): Promise<{ uri: string; width: number; height: number }> {
  throw new Error(UNAVAILABLE);
}
export async function prepareOcrImage(_page: ScanPage): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
  throw new Error(UNAVAILABLE);
}
export async function estimateScanPdf(_pages: readonly ScanPage[], _settings: PdfSettings): Promise<number> {
  return 0;
}
export async function buildScanPdf(
  _pages: readonly ScanPage[],
  _settings: PdfSettings,
  _fileName: string,
  _onProgress?: (done: number, total: number) => void,
): Promise<{ uri: string; bytes: number }> {
  throw new Error(UNAVAILABLE);
}
