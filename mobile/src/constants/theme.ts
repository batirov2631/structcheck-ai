/**
 * Дизайн-система «iOS» (ветка redesign, 2026-12-15): как системные приложения iPhone.
 * Светло-серый фон #F2F2F7 (тёмная тема — чёрный), белые карточки (#1C1C1E), скругления 10–14,
 * системный шрифт, один акцент — системный синий (#007AFF / #0A84FF): только активная вкладка,
 * кнопки и ссылки. Без градиентов, свечения и цветных заливок. Цвета «проходит / не проходит»
 * (success / danger) — прежние.
 * Все цвета берутся отсюда (через useTheme), чтобы светлая и тёмная темы оставались читаемыми.
 * Контраст текста — не ниже 4,5 : 1 (WCAG AA): для мелкого текста акцентным цветом — accentText.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    /** Основной текст. */
    text: '#000000',
    /** Фон экранов (как systemGroupedBackground). */
    background: '#F2F2F7',
    /** Карточки, ячейки списков, поля ввода. */
    backgroundElement: '#FFFFFF',
    /** Чипы, нажатая ячейка, неактивные кнопки. */
    backgroundSelected: '#E5E5EA',
    /** Подписи и подсказки. */
    textSecondary: '#6C6C70',
    /** Ссылки, активные элементы. */
    tint: '#007AFF',
    /** Заливка главных кнопок с белым текстом. */
    primary: '#007AFF',
    /** Акцент — значки, переключатели (текст на нём — onAccent). */
    accent: '#007AFF',
    /** Синий для мелкого текста на белом (контраст ≥ 4,5). */
    accentText: '#0062CC',
    /** Текст и значки на акцентной заливке. */
    onAccent: '#FFFFFF',
    danger: '#C62828',
    success: '#15803D',
    /** Обводка полей и карточек. */
    border: '#E5E5EA',
    /** Тонкий разделитель между ячейками списка. */
    separator: '#C6C6C8',
    /** Серая заливка: дорожка переключателя, поле поиска, подложка активной вкладки. */
    fill: 'rgba(118, 118, 128, 0.12)',
    /** Значки в ячейках списков (линейные, без цветных квадратов). */
    icon: '#3C3C43',
    /** Заливка «стекла», если размытие недоступно. */
    glassFallback: 'rgba(249, 249, 249, 0.94)',

    // ---- оттенки разделов: в iOS-стиле нейтральные (ключи оставлены, чтобы экраны не ломались) ----
    today: '#1C1C1E',
    todaySoft: '#EEF4FF',
    todayText: '#0062CC',
    calc: '#1C1C1E',
    calcSoft: '#F2F2F7',
    calcText: '#0062CC',
    norms: '#1C1C1E',
    normsSoft: '#F2F2F7',
    normsText: '#0062CC',
    chat: '#1C1C1E',
    chatSoft: '#EEF4FF',
    chatText: '#0062CC',
    profile: '#1C1C1E',
    navy: '#1C1C1E',
    navy2: '#007AFF',
    onCalc: '#FFFFFF',
    onNavyAccent: '#C7C7CC',
  },
  dark: {
    text: '#FFFFFF',
    background: '#000000',
    backgroundElement: '#1C1C1E',
    backgroundSelected: '#2C2C2E',
    textSecondary: '#98989F',
    tint: '#0A84FF',
    primary: '#0A84FF',
    accent: '#0A84FF',
    accentText: '#409CFF',
    onAccent: '#FFFFFF',
    danger: '#FF6B6B',
    success: '#3FB950',
    border: '#38383A',
    separator: '#38383A',
    fill: 'rgba(118, 118, 128, 0.24)',
    icon: '#EBEBF5',
    glassFallback: 'rgba(30, 30, 30, 0.92)',

    today: '#2C2C2E',
    todaySoft: '#0A2540',
    todayText: '#409CFF',
    calc: '#2C2C2E',
    calcSoft: '#2C2C2E',
    calcText: '#409CFF',
    norms: '#2C2C2E',
    normsSoft: '#2C2C2E',
    normsText: '#409CFF',
    chat: '#2C2C2E',
    chatSoft: '#0A2540',
    chatText: '#409CFF',
    profile: '#2C2C2E',
    navy: '#2C2C2E',
    navy2: '#0A84FF',
    onCalc: '#FFFFFF',
    onNavyAccent: '#C7C7CC',
  },
} as const;

/** Разделы приложения. */
export type Section = 'today' | 'calc' | 'norms' | 'chat' | 'profile';

/** Фон экранов: ровный, без градиента. */
export const Gradients = {
  light: [Colors.light.background, Colors.light.background, Colors.light.background],
  dark: [Colors.dark.background, Colors.dark.background, Colors.dark.background],
} as const;

/** Скругления (iOS): 10 — кнопки и поля, 12 — карточки и группы ячеек, 14 — крупные блоки. */
export const Radius = {
  sm: 10,
  md: 12,
  lg: 14,
  xl: 14,
  header: 14,
  pill: 999,
} as const;

/** Длительности анимаций, мс (все — не дольше 300). */
export const Motion = {
  fast: 150,
  base: 220,
  slow: 300,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * Системный шрифт: на iPhone — San Francisco, в браузере — системный шрифт устройства.
 * Насыщенность задаётся fontWeight (у системного шрифта все насыщенности — одно семейство).
 */
export const SYSTEM_FONT: string | undefined = Platform.select({
  ios: 'System',
  web: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  default: undefined,
});

/** Совместимость: прежние FontFamily[вес] дают системный шрифт (насыщенность — через fontWeight). */
export const FontFamily = {
  400: SYSTEM_FONT,
  500: SYSTEM_FONT,
  600: SYSTEM_FONT,
  700: SYSTEM_FONT,
  800: SYSTEM_FONT,
} as const;

/** Шкала текста iOS: крупный заголовок 34, раздел 22, заголовок карточки и текст 17, подпись 13. */
export const Type = {
  display: { fontSize: 34, lineHeight: 41, fontWeight: '700', fontFamily: SYSTEM_FONT },
  section: { fontSize: 22, lineHeight: 28, fontWeight: '700', fontFamily: SYSTEM_FONT },
  cardTitle: { fontSize: 17, lineHeight: 22, fontWeight: '600', fontFamily: SYSTEM_FONT },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', fontFamily: SYSTEM_FONT },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400', fontFamily: SYSTEM_FONT },
} as const;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-display)', serif: 'var(--font-serif)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
