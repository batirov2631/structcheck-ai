/**
 * «Фото в PDF»: настройки листа и раскладка фото на листе.
 * Одни и те же функции используют сборка PDF (pdf-lib) и предпросмотр — поэтому они совпадают.
 * Чистые функции без React и нативных модулей — их проверяют тесты.
 *
 * Координаты — в пунктах PDF (1/72 дюйма), отсчёт от левого верхнего угла листа.
 */

import type { CropRect } from './pages';

export type SheetSize = 'A4' | 'A3' | 'A5';
export type Orientation = 'portrait' | 'landscape';
export type OrientationSetting = Orientation | 'auto';
/** fit — вписать в поля; full — вписать во весь лист (поля не учитываются); fill — заполнить лист, лишнее обрезать. */
export type FitMode = 'fit' | 'full' | 'fill';
export type MarginSetting = 'none' | 'narrow' | 'normal';
export type Quality = 'high' | 'medium' | 'small';

export interface PdfSettings {
  sheet: SheetSize;
  orientation: OrientationSetting;
  fit: FitMode;
  margin: MarginSetting;
  quality: Quality;
  pageNumbers: boolean;
}

export const DEFAULT_PDF_SETTINGS: PdfSettings = {
  sheet: 'A4',
  orientation: 'auto',
  fit: 'fit',
  margin: 'narrow',
  quality: 'medium',
  pageNumbers: false,
};

/** Размеры листов в мм (ширина × высота в вертикальном положении), ГОСТ/ISO 216. */
export const SHEET_MM: Record<SheetSize, { w: number; h: number }> = {
  A5: { w: 148, h: 210 },
  A4: { w: 210, h: 297 },
  A3: { w: 297, h: 420 },
};

export const MARGIN_MM: Record<MarginSetting, number> = { none: 0, narrow: 5, normal: 15 };

/** Сжатие фото: длинная сторона и качество JPEG. */
export const QUALITY_PRESETS: Record<Quality, { maxSide: number; jpeg: number }> = {
  high: { maxSide: 2000, jpeg: 0.8 },
  medium: { maxSide: 1600, jpeg: 0.6 },
  small: { maxSide: 1100, jpeg: 0.4 },
};

export const SETTING_LABELS = {
  sheet: { A4: 'A4', A3: 'A3', A5: 'A5' },
  orientation: { portrait: 'Вертикальная', landscape: 'Альбомная', auto: 'Авто' },
  fit: { fit: 'Вписать', full: 'Во весь лист', fill: 'Заполнить' },
  margin: { none: 'Без полей', narrow: 'Узкие 5 мм', normal: 'Обычные 15 мм' },
  quality: { high: 'Высокое', medium: 'Среднее', small: 'Маленький файл' },
} as const;

export function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

/** Ориентация листа для страницы: своя у страницы → общая → «Авто» по пропорциям фото. */
export function resolveOrientation(
  global: OrientationSetting,
  pageOverride: OrientationSetting,
  imageWidth: number,
  imageHeight: number,
): Orientation {
  const choice = pageOverride !== 'auto' ? pageOverride : global;
  if (choice !== 'auto') return choice;
  return imageWidth > imageHeight ? 'landscape' : 'portrait';
}

/** Размер листа в пунктах с учётом ориентации. */
export function sheetSizePt(sheet: SheetSize, orientation: Orientation): { width: number; height: number } {
  const { w, h } = SHEET_MM[sheet];
  const [a, b] = orientation === 'portrait' ? [w, h] : [h, w];
  return { width: mmToPt(a), height: mmToPt(b) };
}

export interface PageLayout {
  orientation: Orientation;
  width: number;
  height: number;
  /** Где лежит фото на листе. */
  image: { x: number; y: number; w: number; h: number };
  /** Что вырезать из фото перед вставкой («Заполнить»); null — фото целиком. */
  crop: CropRect | null;
  /** Номер страницы: центр по горизонтали, расстояние от низа листа до строки, нужна ли белая плашка. */
  number: { centerX: number; bottom: number; plate: boolean };
}

/** Размер цифр номера страницы, пт. */
export const NUMBER_FONT_PT = 9;

/** Номер в поле листа, если поле не меньше 5 мм; иначе — поверх фото на белой плашке. */
function numberPlacement(width: number, marginPt: number): PageLayout['number'] {
  if (marginPt >= mmToPt(5) - 0.01) {
    return { centerX: width / 2, bottom: Math.max(0, (marginPt - NUMBER_FONT_PT * 0.7) / 2), plate: false };
  }
  return { centerX: width / 2, bottom: mmToPt(4), plate: true };
}

/** Раскладка одной страницы-фото на листе. */
export function layoutPage(
  settings: Pick<PdfSettings, 'sheet' | 'orientation' | 'fit' | 'margin'>,
  pageOrientation: OrientationSetting,
  imageWidth: number,
  imageHeight: number,
): PageLayout {
  const orientation = resolveOrientation(settings.orientation, pageOrientation, imageWidth, imageHeight);
  const { width, height } = sheetSizePt(settings.sheet, orientation);
  const marginPt = mmToPt(MARGIN_MM[settings.margin]);
  // Поля работают только во «Вписать»: «Во весь лист» и «Заполнить» занимают лист до края.
  const inner = settings.fit === 'fit' ? marginPt : 0;
  const number = numberPlacement(width, settings.fit === 'fit' ? marginPt : 0);

  if (settings.fit === 'fill') {
    const sheetAspect = width / height;
    const imageAspect = imageWidth / imageHeight;
    let crop: CropRect | null = null;
    if (imageAspect > sheetAspect + 1e-9) {
      const w = sheetAspect / imageAspect; // фото шире листа — режем по бокам
      crop = { x: (1 - w) / 2, y: 0, w, h: 1 };
    } else if (imageAspect < sheetAspect - 1e-9) {
      const h = imageAspect / sheetAspect; // фото выше листа — режем сверху и снизу
      crop = { x: 0, y: (1 - h) / 2, w: 1, h };
    }
    return { orientation, width, height, image: { x: 0, y: 0, w: width, h: height }, crop, number };
  }

  const boxW = width - 2 * inner;
  const boxH = height - 2 * inner;
  const scale = Math.min(boxW / imageWidth, boxH / imageHeight);
  const w = imageWidth * scale;
  const h = imageHeight * scale;
  return {
    orientation,
    width,
    height,
    image: { x: (width - w) / 2, y: (height - h) / 2, w, h },
    crop: null,
    number,
  };
}

/** Раскладка номера на листе с распознанным текстом (вертикальный, поля 15 мм). */
export const TEXT_PAGE_MARGIN_MM = 15;

export function textPageNumber(sheet: SheetSize): PageLayout['number'] {
  const { width } = sheetSizePt(sheet, 'portrait');
  return numberPlacement(width, mmToPt(TEXT_PAGE_MARGIN_MM));
}

/** Размер фото после сжатия до maxSide (без увеличения). */
export function scaledPixels(width: number, height: number, maxSide: number): { width: number; height: number } {
  const k = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

/**
 * Примерный размер PDF: сжимаем несколько первых фото, считаем «байт на пиксель»
 * и умножаем на пиксели всех страниц. Плюс разметка и листы с текстом.
 */
export function estimateFromSample(
  sample: readonly { bytes: number; pixels: number }[],
  allPixels: readonly number[],
  textPages: number,
): number {
  const sampleBytes = sample.reduce((s, x) => s + x.bytes, 0);
  const samplePixels = sample.reduce((s, x) => s + x.pixels, 0);
  const perPixel = samplePixels > 0 ? sampleBytes / samplePixels : 0;
  const images = allPixels.reduce((s, p) => s + p * perPixel, 0);
  return Math.round(images + 4_000 + allPixels.length * 1_500 + textPages * 40_000);
}

/** Прочитать сохранённые настройки: неизвестные и испорченные значения → по умолчанию. */
export function parsePdfSettings(raw: unknown): PdfSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  const d = DEFAULT_PDF_SETTINGS;
  return {
    sheet: pick(r.sheet, ['A4', 'A3', 'A5'], d.sheet),
    orientation: pick(r.orientation, ['portrait', 'landscape', 'auto'], d.orientation),
    fit: pick(r.fit, ['fit', 'full', 'fill'], d.fit),
    margin: pick(r.margin, ['none', 'narrow', 'normal'], d.margin),
    quality: pick(r.quality, ['high', 'medium', 'small'], d.quality),
    pageNumbers: typeof r.pageNumbers === 'boolean' ? r.pageNumbers : d.pageNumbers,
  };
}

/** Следующая ориентация для кнопки у страницы: Авто → Вертикальная → Альбомная → Авто. */
export function nextPageOrientation(o: OrientationSetting): OrientationSetting {
  return o === 'auto' ? 'portrait' : o === 'portrait' ? 'landscape' : 'auto';
}
