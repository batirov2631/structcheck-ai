/**
 * Дизайн-система «Презентация» (выбрана автором 2026-12-15 вместо «Чертежа»): фиолетовый #5B3FE0,
 * тёмно-фиолетовый #1A1446, светлый фон #F3F5FB, крупные скругления и мягкие тени у плиток.
 * Шрифт Manrope, свой оттенок у каждого раздела в одной фиолетово-синей гамме.
 * Все цвета берутся отсюда (через useTheme), чтобы светлая и тёмная темы оставались читаемыми.
 * Контраст текста — не ниже 4,5 : 1 (WCAG AA): для текста акцентным цветом — accentText.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    /** Основной текст («чернила»). */
    text: '#1A1446',
    /** Фон экранов. */
    background: '#F3F5FB',
    /** Карточки, поля ввода, нижняя панель. */
    backgroundElement: '#FFFFFF',
    /** Чипы, нажатое состояние, разделители, неактивные кнопки. */
    backgroundSelected: '#ECE8FD',
    /** Подписи и подсказки. */
    textSecondary: '#5B5A7A',
    /** Ссылки, иконки, активные элементы. */
    tint: '#5B3FE0',
    /** Заливка главных кнопок с белым текстом. */
    primary: '#5B3FE0',
    /** Акцент — заливки, значки, логотип (текст на нём — onAccent). */
    accent: '#5B3FE0',
    /** Акцентный цвет, которым можно писать текст на светлом фоне. */
    accentText: '#4A2FCC',
    /** Текст и значки на акцентной заливке. */
    onAccent: '#FFFFFF',
    danger: '#C62828',
    success: '#15803D',
    /** Тонкие линии и обводка карточек. */
    border: '#E3E1F2',
    /** Заливка «стекла», если размытие недоступно. */
    glassFallback: 'rgba(255, 255, 255, 0.94)',

    // ---- цвет раздела: заливка шапки / мягкий фон / текст этим цветом ----
    today: '#5B3FE0',
    todaySoft: '#ECE8FD',
    todayText: '#4A2FCC',
    calc: '#1A1446',
    calcSoft: '#ECE8FD',
    calcText: '#4A2FCC',
    norms: '#3D4FD6',
    normsSoft: '#E5E8FB',
    normsText: '#2F3FB8',
    chat: '#7B5CF0',
    chatSoft: '#EFEAFE',
    chatText: '#5B3FE0',
    /** Профиль и «Главная» специалиста — тёмно-фиолетовые. */
    profile: '#1A1446',
    /** Тёмные плитки «Расчётов». */
    navy: '#1A1446',
    navy2: '#5B3FE0',
    /** Текст и значки на шапке и плитке цвета «Расчётов». */
    onCalc: '#FFFFFF',
    /** Значки и подписи на тёмных плитках. */
    onNavyAccent: '#C9BDFF',
  },
  dark: {
    text: '#EEEBFF',
    background: '#0E0B26',
    backgroundElement: '#1A1446',
    backgroundSelected: '#2A2170',
    textSecondary: '#B4AEDB',
    tint: '#9D88FF',
    primary: '#5B3FE0',
    accent: '#9D88FF',
    accentText: '#B9A9FF',
    onAccent: '#0E0B26',
    danger: '#FF6B6B',
    success: '#3FB950',
    border: '#2A2170',
    glassFallback: 'rgba(26, 20, 70, 0.94)',

    today: '#4A2FCC',
    todaySoft: '#221A4A',
    todayText: '#B9A9FF',
    calc: '#2A2170',
    calcSoft: '#221A4A',
    calcText: '#B9A9FF',
    norms: '#2F3FB8',
    normsSoft: '#1B2150',
    normsText: '#9DA8FF',
    chat: '#5B3FE0',
    chatSoft: '#221A4A',
    chatText: '#B9A9FF',
    profile: '#1A1446',
    navy: '#2A2170',
    navy2: '#4A2FCC',
    onCalc: '#FFFFFF',
    onNavyAccent: '#C9BDFF',
  },
} as const;

/** Разделы приложения и их цвета (шапки, активная вкладка). */
export type Section = 'today' | 'calc' | 'norms' | 'chat' | 'profile';

/** Фон экранов: ровный, без градиента. */
export const Gradients = {
  light: [Colors.light.background, Colors.light.background, Colors.light.background],
  dark: [Colors.dark.background, Colors.dark.background, Colors.dark.background],
} as const;

/** Скругления: 10 — чипы и кнопки, 18 — карточки, 26 — плитки, 32 — шапки. */
export const Radius = {
  sm: 10,
  md: 18,
  lg: 22,
  xl: 26,
  header: 32,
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
 * Шрифт Manrope (@expo-google-fonts/manrope, работает в Expo Go). У собственного шрифта на iPhone
 * каждая насыщенность — отдельное семейство, поэтому насыщенность выбирается именем семейства.
 */
export const FontFamily = {
  400: 'Manrope_400Regular',
  500: 'Manrope_500Medium',
  600: 'Manrope_600SemiBold',
  700: 'Manrope_700Bold',
  800: 'Manrope_800ExtraBold',
} as const;

export type FontWeightKey = keyof typeof FontFamily;

/** Семейство Manrope для насыщенности (100…900, 'bold', 'normal'). */
export function fontFamilyFor(weight: string | number | undefined): string {
  const w = weight === 'bold' ? 700 : weight === 'normal' || weight === undefined ? 500 : Number(weight);
  const key = (w >= 800 ? 800 : w >= 700 ? 700 : w >= 600 ? 600 : w >= 500 ? 500 : 400) as FontWeightKey;
  return FontFamily[key];
}

/** Шкала текста: заголовок экрана 32/40, раздел 22/28, текст 16/24, подпись 13/18. */
export const Type = {
  display: { fontSize: 32, lineHeight: 40, fontFamily: FontFamily[800] },
  section: { fontSize: 22, lineHeight: 28, fontFamily: FontFamily[800] },
  cardTitle: { fontSize: 17, lineHeight: 22, fontFamily: FontFamily[700] },
  body: { fontSize: 16, lineHeight: 24, fontFamily: FontFamily[500] },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: FontFamily[600] },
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
