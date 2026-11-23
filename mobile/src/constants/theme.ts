/**
 * Дизайн-система «Чертёж» (утверждена автором 2026-11-23): тёмно-синий как калька + оранжевый акцент,
 * свой цвет у каждого раздела, шрифт Manrope, единые отступы и скругления.
 * Все цвета берутся отсюда (через useTheme), чтобы светлая и тёмная темы оставались читаемыми.
 * Контраст текста — не ниже 4,5 : 1 (WCAG AA): оранжевый — только заливки и значки,
 * оранжевый ТЕКСТ — accentText.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    /** Основной текст («чернила»). */
    text: '#0B2545',
    /** Фон экранов. */
    background: '#F4F7FB',
    /** Карточки, поля ввода, нижняя панель. */
    backgroundElement: '#FFFFFF',
    /** Чипы, нажатое состояние, разделители, неактивные кнопки. */
    backgroundSelected: '#E6ECF4',
    /** Подписи и подсказки. */
    textSecondary: '#51627A',
    /** Ссылки, иконки, активные элементы. */
    tint: '#1D5FBF',
    /** Заливка главных кнопок с белым текстом. */
    primary: '#0B2545',
    /** Оранжевый акцент — заливки, значки, логотип (текст на нём — onAccent). */
    accent: '#F28C28',
    /** Оранжевый, которым можно писать текст на светлом фоне. */
    accentText: '#B85C0A',
    /** Текст и значки на оранжевой заливке. */
    onAccent: '#0B2545',
    danger: '#C62828',
    success: '#15803D',
    /** Тонкие линии и обводка карточек. */
    border: '#DCE3EC',
    /** Заливка «стекла», если размытие недоступно. */
    glassFallback: 'rgba(255, 255, 255, 0.94)',

    // ---- цвет раздела: заливка шапки / мягкий фон / текст этим цветом ----
    today: '#0B7A72',
    todaySoft: '#DDF3F1',
    todayText: '#0B6A63',
    calc: '#F28C28',
    calcSoft: '#FDE9D5',
    calcText: '#9A4C06',
    norms: '#2563C9',
    normsSoft: '#E1EAFA',
    normsText: '#1E4FA3',
    chat: '#6D4AFF',
    chatSoft: '#ECE7FF',
    chatText: '#5236D6',
    /** Профиль и «Главная» специалиста — тёмно-синие («чернила»). */
    profile: '#13315C',
    /** Плитки «Расчётов»: тёмно-синие. */
    navy: '#0B2545',
    navy2: '#13315C',
  },
  dark: {
    text: '#EAF1FA',
    background: '#07172B',
    backgroundElement: '#0F2440',
    backgroundSelected: '#1E3A5F',
    textSecondary: '#9FB2CB',
    tint: '#6EA0F2',
    primary: '#2563C9',
    accent: '#F59B45',
    accentText: '#F59B45',
    onAccent: '#0B2545',
    danger: '#FF6B6B',
    success: '#3FB950',
    border: '#1E3A5F',
    glassFallback: 'rgba(15, 36, 64, 0.94)',

    today: '#0A5F59',
    todaySoft: '#0F3A3A',
    todayText: '#2BB3A8',
    calc: '#F59B45',
    calcSoft: '#3A2A14',
    calcText: '#F8C08A',
    norms: '#1D4E89',
    normsSoft: '#12294A',
    normsText: '#6EA0F2',
    chat: '#4B32C9',
    chatSoft: '#221A4A',
    chatText: '#A08CFF',
    profile: '#13315C',
    navy: '#13315C',
    navy2: '#1D3F6E',
  },
} as const;

/** Разделы приложения и их цвета (шапки, активная вкладка). */
export type Section = 'today' | 'calc' | 'norms' | 'chat' | 'profile';

/** Фон экранов: ровный, без градиента (стиль «Чертёж»). */
export const Gradients = {
  light: ['#F4F7FB', '#F4F7FB', '#F4F7FB'],
  dark: ['#07172B', '#07172B', '#07172B'],
} as const;

/** Скругления: 8 — чипы и кнопки, 14 — карточки, 22 — плитки и шапки. */
export const Radius = {
  sm: 8,
  md: 14,
  lg: 18,
  xl: 22,
  header: 28,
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
