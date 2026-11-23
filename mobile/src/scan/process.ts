/**
 * Обработка страниц скана на телефоне (без интернета):
 *  - выбор фото: камера или несколько из галереи (expo-image-picker);
 *  - поворот и обрезка (expo-image-manipulator);
 *  - фильтр «Документ»: ч/б + контраст (Skia — у expo-image-manipulator фильтров нет);
 *  - подготовка картинок для PDF со сжатием.
 * Готовая страница всегда собирается из исходника по «рецепту» — правки можно отменить.
 */

import { ImageFormat, Skia } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import {
  COMPRESSION_STEPS,
  cropToPixels,
  documentMatrix,
  estimatePdfBytes,
  isFullCrop,
  MAX_PAGES,
  newPageId,
  PDF_LIMIT_BYTES,
  rotatedSize,
  type ScanPage,
} from './pages';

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

type PdfImage = { dataUri: string; text: string | null };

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

/**
 * Картинки для PDF: сжимаем; если PDF выходит больше 14 МБ — сжимаем сильнее.
 * Возвращает data:-адреса для HTML и оценку размера.
 */
export async function preparePdfImages(
  pages: readonly ScanPage[],
): Promise<{ images: PdfImage[]; estimatedBytes: number }> {
  let last: { images: PdfImage[]; estimatedBytes: number } | null = null;
  for (const step of COMPRESSION_STEPS) {
    const images: PdfImage[] = [];
    const lengths: number[] = [];
    for (const p of pages) {
      const ctx = ImageManipulator.manipulate(p.renderedUri);
      if (Math.max(p.renderedWidth, p.renderedHeight) > step.maxSide) {
        ctx.resize(p.renderedWidth >= p.renderedHeight ? { width: step.maxSide } : { height: step.maxSide });
      }
      const img = await ctx.renderAsync();
      const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: step.quality, base64: true });
      const b64 = saved.base64 ?? '';
      lengths.push(b64.length);
      images.push({ dataUri: `data:image/jpeg;base64,${b64}`, text: p.textInPdf ? p.text : null });
    }
    last = { images, estimatedBytes: estimatePdfBytes(lengths) };
    if (last.estimatedBytes <= PDF_LIMIT_BYTES) return last;
  }
  return last!;
}
