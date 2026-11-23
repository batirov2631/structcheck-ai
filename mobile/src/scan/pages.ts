/**
 * «Фото в PDF»: страницы скана и операции с ними.
 * Чистые функции без React и нативных модулей — их проверяют тесты.
 *
 * У страницы хранится исходное фото и «рецепт» правок (поворот, обрезка, фильтр).
 * Готовая картинка пересобирается из исходника, поэтому любую правку можно отменить.
 */

import type { OrientationSetting } from './layout';

export const MAX_PAGES = 30;

export type Rotation = 0 | 90 | 180 | 270;
export type PageFilter = 'none' | 'document';

/** Обрезка в долях (0…1) от картинки после поворота. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScanPage {
  id: string;
  /** Исходное фото (уже уменьшенное до разумного размера). */
  sourceUri: string;
  sourceWidth: number;
  sourceHeight: number;
  rotation: Rotation;
  crop: CropRect | null;
  filter: PageFilter;
  /** Готовая картинка с правками (для миниатюры и PDF). */
  renderedUri: string;
  renderedWidth: number;
  renderedHeight: number;
  /** Текст, распознанный Gemini («Распознать текст»); null — не распознавали. */
  text: string | null;
  /** Добавить текст в PDF отдельным листом после фото. */
  textInPdf: boolean;
  /** Ориентация листа для этой страницы; 'auto' — как в настройках PDF. */
  orientation: OrientationSetting;
}

export function newPageId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Добавить страницы, не больше MAX_PAGES. Возвращает, сколько не поместилось. */
export function addPages(list: readonly ScanPage[], added: readonly ScanPage[]): { pages: ScanPage[]; rejected: number } {
  const free = Math.max(0, MAX_PAGES - list.length);
  return { pages: [...list, ...added.slice(0, free)], rejected: Math.max(0, added.length - free) };
}

/** Переставить страницу с места from на место to (индексы с 0). */
export function movePage<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return [...list];
  const target = Math.max(0, Math.min(list.length - 1, to));
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

export function removePage(list: readonly ScanPage[], id: string): ScanPage[] {
  return list.filter((p) => p.id !== id);
}

/** Поворот на 90° по часовой: 0 → 90 → 180 → 270 → 0. */
export function rotateCw(r: Rotation): Rotation {
  return ((r + 90) % 360) as Rotation;
}

/**
 * Рамка обрезки при повороте картинки на 90° по часовой:
 * точка (x, y) переходит в (1 − y, x), поэтому рамка «поворачивается» вместе с фото.
 */
export function rotateCropCw(c: CropRect | null): CropRect | null {
  if (!c) return null;
  return { x: 1 - (c.y + c.h), y: c.x, w: c.h, h: c.w };
}

/** Размер картинки после поворота: при 90° и 270° ширина и высота меняются местами. */
export function rotatedSize(w: number, h: number, r: Rotation): { width: number; height: number } {
  return r === 90 || r === 270 ? { width: h, height: w } : { width: w, height: h };
}

/** Рамка в пикселях для expo-image-manipulator (целые, внутри картинки). */
export function cropToPixels(c: CropRect, width: number, height: number) {
  const originX = Math.max(0, Math.min(width - 1, Math.round(c.x * width)));
  const originY = Math.max(0, Math.min(height - 1, Math.round(c.y * height)));
  return {
    originX,
    originY,
    width: Math.max(1, Math.min(width - originX, Math.round(c.w * width))),
    height: Math.max(1, Math.min(height - originY, Math.round(c.h * height))),
  };
}

/** Рамка, которая почти совпадает со всей картинкой, — это «без обрезки». */
export function isFullCrop(c: CropRect | null): boolean {
  return !c || (c.x <= 0.005 && c.y <= 0.005 && c.w >= 0.99 && c.h >= 0.99);
}

/** Привести рамку к допустимой: внутри 0…1, не меньше 5 % по каждой стороне. */
export function clampCrop(c: CropRect): CropRect {
  const MIN = 0.05;
  const x = Math.max(0, Math.min(1 - MIN, c.x));
  const y = Math.max(0, Math.min(1 - MIN, c.y));
  return { x, y, w: Math.max(MIN, Math.min(1 - x, c.w)), h: Math.max(MIN, Math.min(1 - y, c.h)) };
}

// ---- фильтр «Документ» ----

/**
 * Цветовая матрица 4×5 (Skia, значения 0…1): серый по яркости (0,299 R + 0,587 G + 0,114 B),
 * контраст и небольшое осветление — бумага становится белой, текст тёмным.
 */
export function documentMatrix(contrast = 1.6, brighten = 0.08): number[] {
  const t = 0.5 * (1 - contrast) + brighten;
  const row = [0.299 * contrast, 0.587 * contrast, 0.114 * contrast, 0, t];
  return [...row, ...row, ...row, 0, 0, 0, 1, 0];
}

/** Применить матрицу к цвету (0…1) — для тестов и проверки. */
export function applyMatrix(m: number[], r: number, g: number, b: number): [number, number, number] {
  const ch = (i: number) => Math.max(0, Math.min(1, m[i] * r + m[i + 1] * g + m[i + 2] * b + m[i + 4]));
  return [ch(0), ch(5), ch(10)];
}

// ---- PDF ----

/** Имя файла: что ввёл пользователь, иначе «Скан 23.11.2026»; без запрещённых символов. */
export function scanFileName(name: string, date: Date): string {
  const d = `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
  const base = (name.trim() || `Скан ${d}`).replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80).trim();
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

export function defaultScanName(date: Date): string {
  return scanFileName('', date).replace(/\.pdf$/, '');
}

/** Больше ~14 МБ PDF неудобно отправлять (почта, мессенджеры) — предупреждаем. */
export const PDF_LIMIT_BYTES = 14 * 1024 * 1024;

/** «6,2 МБ», «850 КБ». */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
}

/** Подпись над распознанным текстом в PDF: текст писал ИИ, его нужно сверить с фото. */
export const OCR_PDF_NOTE = 'распознан ИИ (Gemini), сверьте с фото';

function escapeText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * HTML листа с распознанным текстом для expo-print. Поля листа задаёт сам expo-print (margins),
 * поэтому они есть и на продолжении длинного текста.
 */
export function buildTextPageHtml(text: string, pageNumber: number): string {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light only">
<style>
  html, body { margin: 0; padding: 0; background: #ffffff; }
  body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; color: #111111; }
  .note { margin: 0 0 6mm; font-size: 9pt; color: #666666; }
  .body { white-space: pre-wrap; font-size: 11pt; line-height: 1.45; overflow-wrap: anywhere; }
</style>
</head>
<body>
<p class="note">Текст страницы ${pageNumber} — ${OCR_PDF_NOTE}</p>
<div class="body">${escapeText(text.trim())}</div>
</body>
</html>`;
}
