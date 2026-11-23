/**
 * Обработка страниц скана на телефоне (без интернета):
 *  - выбор фото: камера или несколько из галереи (expo-image-picker);
 *  - поворот и обрезка (expo-image-manipulator);
 *  - фильтр «Документ»: ч/б + контраст (Skia — у expo-image-manipulator фильтров нет);
 *  - сборка PDF: фото обрезаются и сжимаются под раскладку листа (layout.ts), листы с текстом
 *    делает expo-print, всё вместе склеивает pdf-lib (assemble.ts).
 * Готовая страница всегда собирается из исходника по «рецепту» — правки можно отменить.
 */

import { ImageFormat, Skia } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { assemblePdf, type PdfPart } from './assemble';
import {
  estimateFromSample,
  layoutPage,
  mmToPt,
  QUALITY_PRESETS,
  scaledPixels,
  sheetSizePt,
  TEXT_PAGE_MARGIN_MM,
  textPageNumber,
  type PageLayout,
  type PdfSettings,
} from './layout';
import { buildTextPageHtml, cropToPixels, documentMatrix, isFullCrop, MAX_PAGES, newPageId, rotatedSize, type ScanPage } from './pages';

/** Исходник храним не больше 2000 px — хватает для A4 и не тратит память. */
const SOURCE_MAX_SIDE = 2000;

export type PickPagesResult =
  | { ok: true; pages: ScanPage[] }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

async function importAsset(asset: { uri: string; width: number; height: number }): Promise<ScanPage> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > SOURCE_MAX_SIDE) {
    ctx.resize(asset.width >= asset.height ? { width: SOURCE_MAX_SIDE } : { height: SOURCE_MAX_SIDE });
  }
  const img = await ctx.renderAsync();
  const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return {
    id: newPageId(),
    sourceUri: saved.uri,
    sourceWidth: saved.width,
    sourceHeight: saved.height,
    rotation: 0,
    crop: null,
    filter: 'none',
    renderedUri: saved.uri,
    renderedWidth: saved.width,
    renderedHeight: saved.height,
    text: null,
    textInPdf: false,
    orientation: 'auto',
  };
}

/** Камера — одно фото; галерея — несколько (не больше, чем осталось места до 30). */
export async function pickPages(source: 'camera' | 'library', freeSlots: number): Promise<PickPagesResult> {
  try {
    if (freeSlots <= 0) {
      return { ok: false, cancelled: false, message: `Уже ${MAX_PAGES} страниц — это максимум для одного PDF.` };
    }
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        return { ok: false, cancelled: false, message: 'Нет доступа к камере. Разрешите: Настройки iPhone → Expo Go → Камера.' };
      }
    }
    const picked =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 1,
            allowsMultipleSelection: true,
            selectionLimit: freeSlots,
            orderedSelection: true,
          });
    if (picked.canceled || !picked.assets?.length) return { ok: false, cancelled: true };

    const pages: ScanPage[] = [];
    for (const asset of picked.assets.slice(0, freeSlots)) pages.push(await importAsset(asset));
    return { ok: true, pages };
  } catch {
    return { ok: false, cancelled: false, message: 'Не удалось добавить фото. Попробуйте ещё раз.' };
  }
}

/** Фильтр «Документ» через Skia: рисуем картинку с цветовой матрицей и сохраняем в JPEG. */
async function applyDocumentFilter(uri: string, id: string): Promise<string> {
  const data = await Skia.Data.fromURI(uri);
  const image = Skia.Image.MakeImageFromEncoded(data);
  if (!image) throw new Error('Не удалось открыть картинку');
  const w = image.width();
  const h = image.height();
  const surface = Skia.Surface.Make(w, h);
  if (!surface) throw new Error('Не удалось подготовить фильтр');
  const paint = Skia.Paint();
  paint.setColorFilter(Skia.ColorFilter.MakeMatrix(documentMatrix()));
  surface.getCanvas().drawImageRect(image, Skia.XYWHRect(0, 0, w, h), Skia.XYWHRect(0, 0, w, h), paint);
  surface.flush();
  const base64 = surface.makeImageSnapshot().encodeToBase64(ImageFormat.JPEG, 88);
  const out = new File(Paths.cache, `scan-${id}-${Date.now()}-doc.jpg`);
  await out.write(base64, { encoding: 'base64' });
  return out.uri;
}

/** Собрать готовую страницу из исходника: поворот → обрезка → фильтр. */
export async function renderPage(page: ScanPage): Promise<ScanPage> {
  const ctx = ImageManipulator.manipulate(page.sourceUri);
  if (page.rotation !== 0) ctx.rotate(page.rotation);
  const size = rotatedSize(page.sourceWidth, page.sourceHeight, page.rotation);
  if (page.crop && !isFullCrop(page.crop)) ctx.crop(cropToPixels(page.crop, size.width, size.height));
  const img = await ctx.renderAsync();
  const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });

  let uri = saved.uri;
  if (page.filter === 'document') uri = await applyDocumentFilter(saved.uri, page.id);
  return { ...page, renderedUri: uri, renderedWidth: saved.width, renderedHeight: saved.height };
}

/** Картинка только с поворотом (без обрезки и фильтра) — на ней рисуем рамку обрезки. */
export async function renderRotatedOnly(page: ScanPage): Promise<{ uri: string; width: number; height: number }> {
  if (page.rotation === 0) return { uri: page.sourceUri, width: page.sourceWidth, height: page.sourceHeight };
  const img = await ImageManipulator.manipulate(page.sourceUri).rotate(page.rotation).renderAsync();
  const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/** Фото для «Распознать текст»: готовая страница, до 2000 px, JPEG 0,8 — мелкий текст ещё читается. */
export async function prepareOcrImage(page: ScanPage): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
  const ctx = ImageManipulator.manipulate(page.renderedUri);
  if (Math.max(page.renderedWidth, page.renderedHeight) > SOURCE_MAX_SIDE) {
    ctx.resize(page.renderedWidth >= page.renderedHeight ? { width: SOURCE_MAX_SIDE } : { height: SOURCE_MAX_SIDE });
  }
  const img = await ctx.renderAsync();
  const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) throw new Error('Не удалось подготовить фото');
  return { base64: saved.base64, mimeType: 'image/jpeg' };
}

/** Сколько первых страниц сжимаем, чтобы оценить размер PDF. */
const ESTIMATE_SAMPLE = 3;

/** Фото страницы под лист: «Заполнить» — вырезаем кусок с пропорциями листа; затем сжатие по качеству. */
async function photoForPdf(
  page: ScanPage,
  layout: PageLayout,
  settings: PdfSettings,
): Promise<{ base64: string; pixels: number }> {
  const preset = QUALITY_PRESETS[settings.quality];
  const ctx = ImageManipulator.manipulate(page.renderedUri);
  let w = page.renderedWidth;
  let h = page.renderedHeight;
  if (layout.crop) {
    const px = cropToPixels(layout.crop, w, h);
    ctx.crop(px);
    w = px.width;
    h = px.height;
  }
  const target = scaledPixels(w, h, preset.maxSide);
  if (target.width < w) ctx.resize({ width: target.width, height: target.height });
  const img = await ctx.renderAsync();
  const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: preset.jpeg, base64: true });
  if (!saved.base64) throw new Error('Не удалось подготовить фото');
  return { base64: saved.base64, pixels: saved.width * saved.height };
}

function layoutFor(page: ScanPage, settings: PdfSettings): PageLayout {
  return layoutPage(settings, page.orientation, page.renderedWidth, page.renderedHeight);
}

/** Пиксели страницы после обрезки «Заполнить» и сжатия — без самого сжатия (для оценки). */
function expectedPixels(page: ScanPage, settings: PdfSettings): number {
  const { crop } = layoutFor(page, settings);
  const px = crop ? cropToPixels(crop, page.renderedWidth, page.renderedHeight) : { width: page.renderedWidth, height: page.renderedHeight };
  const t = scaledPixels(px.width, px.height, QUALITY_PRESETS[settings.quality].maxSide);
  return t.width * t.height;
}

function hasPdfText(p: ScanPage): boolean {
  return p.textInPdf && !!p.text?.trim();
}

/** Примерный размер PDF до сборки: сжимаем до 3 первых страниц и пересчитываем на все. */
export async function estimateScanPdf(pages: readonly ScanPage[], settings: PdfSettings): Promise<number> {
  const sample: { bytes: number; pixels: number }[] = [];
  for (const p of pages.slice(0, ESTIMATE_SAMPLE)) {
    const photo = await photoForPdf(p, layoutFor(p, settings), settings);
    sample.push({ bytes: photo.base64.length * 0.75, pixels: photo.pixels });
  }
  return estimateFromSample(
    sample,
    pages.map((p) => expectedPixels(p, settings)),
    pages.filter(hasPdfText).length,
  );
}

/** Лист(ы) с распознанным текстом: expo-print, вертикальный лист выбранного размера, поля 15 мм. */
async function textPdf(text: string, pageNumber: number, settings: PdfSettings): Promise<Uint8Array> {
  const size = sheetSizePt(settings.sheet, 'portrait');
  const m = mmToPt(TEXT_PAGE_MARGIN_MM);
  const { uri } = await Print.printToFileAsync({
    html: buildTextPageHtml(text, pageNumber),
    width: size.width,
    height: size.height,
    margins: { left: m, right: m, top: m, bottom: m },
  });
  const file = new File(uri);
  const bytes = await file.bytes();
  file.delete();
  return bytes;
}

/** Собрать PDF и сохранить во временную папку. Возвращает адрес файла и его размер. */
export async function buildScanPdf(
  pages: readonly ScanPage[],
  settings: PdfSettings,
  fileName: string,
  onProgress?: (done: number, total: number) => void,
): Promise<{ uri: string; bytes: number }> {
  const parts: PdfPart[] = [];
  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i, pages.length);
    const p = pages[i];
    const layout = layoutFor(p, settings);
    const photo = await photoForPdf(p, layout, settings);
    parts.push({ kind: 'photo', jpeg: photo.base64, layout });
    if (hasPdfText(p)) {
      parts.push({ kind: 'text', pdf: await textPdf(p.text!, i + 1, settings), number: textPageNumber(settings.sheet) });
    }
  }
  onProgress?.(pages.length, pages.length);
  const pdf = await assemblePdf(parts, { pageNumbers: settings.pageNumbers, title: fileName.replace(/\.pdf$/i, '') });
  const out = new File(Paths.cache, fileName);
  if (out.exists) out.delete();
  await out.write(pdf);
  return { uri: out.uri, bytes: pdf.length };
}
