/**
 * Единая тема приложения: палитра «Чертёж», градиент фона, отступы, скругления, длительности анимаций.
 * Все цвета берутся отсюда (через useTheme), чтобы светлая и тёмная темы оставались читаемыми.
 *
 * Палитра: синий чертежа (tint/primary), тёплый оранжевый акцент «как каска» (accent),
 * спокойные серо-синие нейтральные. Контраст текста — не ниже 4,5 : 1 (WCAG AA).
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    /** Основной текст. */
    text: '#0F172A',
    /** Сплошной фон (поля ввода, запасной фон без градиента). */
    background: '#F4F6FB',
    /** Карточки поверх градиента — полупрозрачные, чтобы был виден фон. */
    backgroundElement: 'rgba(255, 255, 255, 0.78)',
    /** Чипы, нажатое состояние, разделители. */
    backgroundSelected: '#E2E8F3',
    /** Подписи и подсказки. */
    textSecondary: '#526078',
    /** Ссылки, иконки, активная вкладка. */
    tint: '#2563EB',
    /** Заливка кнопок с белым текстом. */
    primary: '#2563EB',
    /** Акцент: «Сегодня», логотип, бейджи. */
    accent: '#F97316',
    /** Ошибки, «просрочено». */
    danger: '#DC2626',
    /** «Действует», «сервер работает». */
    success: '#15803D',
    /** Тонкая обводка стеклянных поверхностей. */
    border: 'rgba(15, 23, 42, 0.08)',
    /** Запасная заливка «стекла», если размытие недоступно (Android, веб). */
    glassFallback: 'rgba(255, 255, 255, 0.92)',
  },
  dark: {
    text: '#F1F5F9',
    background: '#0E1526',
    backgroundElement: 'rgba(27, 35, 51, 0.78)',
    backgroundSelected: '#2A3448',
    textSecondary: '#A3AEC4',
    tint: '#6B97FF',
    primary: '#2F6BEA',
    accent: '#FB923C',
    danger: '#FF6B6B',
    success: '#3FB950',
    border: 'rgba(255, 255, 255, 0.08)',
    glassFallback: 'rgba(20, 27, 42, 0.94)',
  },
} as const;

/** Мягкий градиент фона под стеклом (сверху вниз). */
export const Gradients = {
  light: ['#E6EEFB', '#F3F0FA', '#FBF5EC'],
  dark: ['#0A1020', '#10192D', '#1A1428'],
} as const;

/** Скругления углов. */
export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

/** Длительности анимаций, мс (все — не дольше 300). */
export const Motion = {
  fast: 150,
  base: 220,
  slow: 300,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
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
