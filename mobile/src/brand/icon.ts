/**
 * Иконка «Стройка, ночной вариант» (выбрана автором 2026-12-15): кран, три дома с окнами на тёмно-синем.
 * Рисунок автора — SVG 140×140. Один источник для значка приложения, логотипа на экранах входа и
 * заставке и шапки PDF-отчёта. Без градиентов.
 *  - iconSvg() — без названия: значок приложения, значок сайта. small — без окон и троса (для 16–48 px).
 *  - iconSvg({ title: true }) — с названием «StructCheck» сверху, рисунок 75 % и ниже.
 */

export const ICON_BG = '#1C2541';
export const ICON_ORANGE = '#FF9F0A';

/** Кран и земля. */
const CRANE = 'M60 30h66v5H60z M106 35h6v91h-6z M114 35h10v7h-10z M63 52h10v7H63z M16 126h108v4H16z';
/** Трос с грузом. */
const CABLE = 'M68 35V52';
/** Дома. */
const HOUSES = 'M22 74h22v52H22z M48 62h26v64H48z M78 86h22v40H78z';
/** Окна. */
const WINDOWS =
  'M28 82h4v5h-4z M36 82h4v5h-4z M28 94h4v5h-4z M36 94h4v5h-4z M54 70h5v6h-5z M64 70h5v6h-5z M54 84h5v6h-5z M64 84h5v6h-5z M54 98h5v6h-5z M64 98h5v6h-5z M84 94h4v5h-4z M92 94h4v5h-4z';

/** Рисунок без фона (система координат 140×140). */
export function iconArt({ small = false, mono }: { small?: boolean; mono?: string } = {}): string {
  const orange = mono ?? ICON_ORANGE;
  return [
    `<path d="${CRANE}" fill="${orange}"/>`,
    small ? '' : `<path d="${CABLE}" stroke="${orange}" stroke-width="2"/>`,
    `<path d="${HOUSES}" fill="${mono ?? '#3A506B'}"/>`,
    small || mono ? '' : `<path d="${WINDOWS}" fill="#FFD60A"/>`,
  ].join('');
}

export interface IconSvgOptions {
  /** Название «StructCheck» сверху, рисунок 75 % и ниже. */
  title?: boolean;
  /** Скруглить фон (rx 30). Значку приложения не нужно — iOS скругляет сама. */
  rounded?: boolean;
  /** Упрощённый рисунок для мелких размеров. */
  small?: boolean;
  /** Ширина и высота в разметке (по умолчанию — по размеру контейнера). */
  size?: number;
  /** Шрифт названия (в HTML — системный стек; в приложении не задаётся — берётся системный). */
  fontFamily?: string;
}

export function iconSvg({ title = false, rounded = false, small = false, size, fontFamily }: IconSvgOptions = {}): string {
  const dims = size === undefined ? 'width="100%" height="100%"' : `width="${size}" height="${size}"`;
  const bg = `<rect width="140" height="140"${rounded ? ' rx="30"' : ''} fill="${ICON_BG}"/>`;
  const art = iconArt({ small });
  const body = title
    ? `<text x="70" y="35" text-anchor="middle" fill="#FFFFFF" font-size="18" font-weight="800" letter-spacing="-0.4"${
        fontFamily ? ` font-family="${fontFamily}"` : ''
      }>StructCheck</text><g transform="translate(17.5 33) scale(0.75)">${art}</g>`
    : art;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140" ${dims}>${bg}${body}</svg>`;
}

/** Системный шрифт для HTML (PDF, веб, картинки иконок). */
export const HTML_SYSTEM_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";
