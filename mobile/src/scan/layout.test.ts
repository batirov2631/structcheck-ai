import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PDF_SETTINGS,
  estimateFromSample,
  layoutPage,
  mmToPt,
  nextPageOrientation,
  parsePdfSettings,
  resolveOrientation,
  scaledPixels,
  sheetSizePt,
  textPageNumber,
  type PdfSettings,
} from './layout';

const base: PdfSettings = { ...DEFAULT_PDF_SETTINGS };

describe('лист', () => {
  it('A4 = 595,3 × 841,9 пт; альбомный — стороны меняются местами; A3 и A5', () => {
    const a4 = sheetSizePt('A4', 'portrait');
    expect(a4.width).toBeCloseTo(595.28, 1);
    expect(a4.height).toBeCloseTo(841.89, 1);
    expect(sheetSizePt('A4', 'landscape')).toEqual({ width: a4.height, height: a4.width });
    expect(sheetSizePt('A3', 'portrait').width).toBeCloseTo(a4.height, 6);
    expect(sheetSizePt('A5', 'portrait').width).toBeCloseTo(mmToPt(148), 6);
  });

  it('«Авто»: широкое фото — альбомный, высокое и квадратное — вертикальный', () => {
    expect(resolveOrientation('auto', 'auto', 4000, 3000)).toBe('landscape');
    expect(resolveOrientation('auto', 'auto', 3000, 4000)).toBe('portrait');
    expect(resolveOrientation('auto', 'auto', 1000, 1000)).toBe('portrait');
  });

  it('своя ориентация страницы важнее общей; общая — важнее «Авто»', () => {
    expect(resolveOrientation('portrait', 'auto', 4000, 3000)).toBe('portrait');
    expect(resolveOrientation('portrait', 'landscape', 3000, 4000)).toBe('landscape');
    expect(resolveOrientation('auto', 'portrait', 4000, 3000)).toBe('portrait');
  });

  it('кнопка у страницы: Авто → Вертикальная → Альбомная → Авто', () => {
    expect(nextPageOrientation('auto')).toBe('portrait');
    expect(nextPageOrientation('portrait')).toBe('landscape');
    expect(nextPageOrientation('landscape')).toBe('auto');
  });
});

describe('размещение фото', () => {
  it('«Вписать» с полями 15 мм: фото целиком, по центру, не выходит за поля, пропорции те же', () => {
    const l = layoutPage({ ...base, orientation: 'portrait', margin: 'normal' }, 'auto', 4000, 3000);
    const m = mmToPt(15);
    expect(l.image.x).toBeCloseTo(m, 6); // широкое фото упирается в боковые поля
    expect(l.image.w).toBeCloseTo(l.width - 2 * m, 6);
    expect(l.image.w / l.image.h).toBeCloseTo(4 / 3, 6);
    expect(l.image.y).toBeGreaterThan(m);
    expect(l.image.y + l.image.h / 2).toBeCloseTo(l.height / 2, 6);
    expect(l.crop).toBeNull();
  });

  it('«Во весь лист»: поля не учитываются, фото до края листа', () => {
    const l = layoutPage({ ...base, orientation: 'portrait', margin: 'normal', fit: 'full' }, 'auto', 4000, 3000);
    expect(l.image.x).toBeCloseTo(0, 6);
    expect(l.image.w).toBeCloseTo(l.width, 6);
    expect(l.image.w / l.image.h).toBeCloseTo(4 / 3, 6);
  });

  it('«Без полей» + «Вписать» = «Во весь лист»', () => {
    const a = layoutPage({ ...base, margin: 'none', fit: 'fit' }, 'auto', 3000, 4000);
    const b = layoutPage({ ...base, margin: 'none', fit: 'full' }, 'auto', 3000, 4000);
    expect(a.image).toEqual(b.image);
  });

  it('«Заполнить»: фото на весь лист, лишнее по бокам обрезается поровну', () => {
    const l = layoutPage({ ...base, orientation: 'portrait', fit: 'fill' }, 'auto', 4000, 3000);
    expect(l.image).toEqual({ x: 0, y: 0, w: l.width, h: l.height });
    const sheetAspect = l.width / l.height;
    expect(l.crop!.h).toBe(1);
    expect(l.crop!.w).toBeCloseTo(sheetAspect / (4 / 3), 6);
    expect(l.crop!.x).toBeCloseTo((1 - l.crop!.w) / 2, 6);
    // вырезанный кусок имеет пропорции листа
    expect((4000 * l.crop!.w) / (3000 * l.crop!.h)).toBeCloseTo(sheetAspect, 6);
  });

  it('«Заполнить»: высокое фото режется сверху и снизу; фото с пропорциями листа — без обрезки', () => {
    const tall = layoutPage({ ...base, orientation: 'portrait', fit: 'fill' }, 'auto', 1000, 3000);
    expect(tall.crop!.w).toBe(1);
    expect(tall.crop!.y).toBeCloseTo((1 - tall.crop!.h) / 2, 6);
    const exact = layoutPage({ ...base, orientation: 'portrait', fit: 'fill' }, 'auto', 2100, 2970);
    expect(exact.crop).toBeNull();
  });

  it('номер страницы: в поле, если поле ≥ 5 мм; иначе на плашке поверх фото', () => {
    expect(layoutPage({ ...base, margin: 'normal' }, 'auto', 3000, 4000).number.plate).toBe(false);
    expect(layoutPage({ ...base, margin: 'narrow' }, 'auto', 3000, 4000).number.plate).toBe(false);
    expect(layoutPage({ ...base, margin: 'none' }, 'auto', 3000, 4000).number.plate).toBe(true);
    expect(layoutPage({ ...base, margin: 'normal', fit: 'fill' }, 'auto', 3000, 4000).number.plate).toBe(true);
    const n = layoutPage({ ...base, margin: 'normal' }, 'auto', 3000, 4000).number;
    expect(n.bottom).toBeGreaterThan(0);
    expect(n.bottom).toBeLessThan(mmToPt(15));
    expect(textPageNumber('A4').plate).toBe(false);
  });
});

describe('размер и настройки', () => {
  it('сжатие: длинная сторона до maxSide, маленькие фото не увеличиваем', () => {
    expect(scaledPixels(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(scaledPixels(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });

  it('оценка размера по образцу: байт на пиксель × все пиксели', () => {
    // образец: 1 Мпикс → 200 КБ; всего 10 страниц по 1 Мпикс → ~2 МБ
    const est = estimateFromSample([{ bytes: 200_000, pixels: 1_000_000 }], Array(10).fill(1_000_000), 0);
    expect(est).toBeGreaterThan(2_000_000);
    expect(est).toBeLessThan(2_030_000);
    expect(estimateFromSample([], [1000], 0)).toBeGreaterThan(0);
  });

  it('сохранённые настройки: испорченные значения → по умолчанию', () => {
    expect(parsePdfSettings(null)).toEqual(DEFAULT_PDF_SETTINGS);
    expect(parsePdfSettings({ sheet: 'A3', fit: 'zoom', pageNumbers: 'да' })).toEqual({ ...DEFAULT_PDF_SETTINGS, sheet: 'A3' });
    const all: PdfSettings = { sheet: 'A5', orientation: 'landscape', fit: 'fill', margin: 'none', quality: 'small', pageNumbers: true };
    expect(parsePdfSettings(JSON.parse(JSON.stringify(all)))).toEqual(all);
  });
});
