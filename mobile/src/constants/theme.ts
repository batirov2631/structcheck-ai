/**
 * Дизайн-система «Чертёж» (утверждена автором 2026-11-23): тёмно-синий как калька + оранжевый акцент,
 * свой цвет у каждого раздела, шрифт Manrope, единые отступы и скругления.
 * Все цвета берутся отсюда (через useTheme), чтобы светлая и тёмная темы оставались читаемыми.
 * Контраст текста — не ниже 4,5 : 1 (WCAG AA): оранжевый — только заливки и значки,
 * оранжевый ТЕКСТ — accentText.
 */

import '@/global.css';

import { Platform } from 'react-native';

const BASE_COLORS = {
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
    /** Текст и значки на шапке и плитке цвета «Расчётов». */
    onCalc: '#0B2545',
    /** Значки и подписи на тёмных плитках. */
    onNavyAccent: '#F59B45',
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
    onCalc: '#0B2545',
    onNavyAccent: '#F59B45',
  },
};

type Palette = { [K in keyof typeof BASE_COLORS.light]: string };

/**
 * ВРЕМЕННО (выбор дизайна, 2026-12-15): варианты для сравнения на скриншотах.
 * EXPO_PUBLIC_THEME_VARIANT=A — «Презентация» (фиолетовый), B — «Чертёж 2.0». Без переменной — текущий «Чертёж».
 * После выбора автора нужный вариант станет основным, а переключатель уберём.
 */
export const THEME_VARIANT: 'current' | 'A' | 'B' =
  process.env.EXPO_PUBLIC_THEME_VARIANT === 'A' ? 'A' : process.env.EXPO_PUBLIC_THEME_VARIANT === 'B' ? 'B' : 'current';

const VARIANT_COLORS: Record<'A' | 'B', { light: Partial<Palette>; dark: Partial<Palette> }> = {
  // «Презентация»: фиолетовый #5B3FE0, тёмно-фиолетовый #1A1446, светлый фон #F3F5FB.
  A: {
    light: {
      text: '#1A1446',
      background: '#F3F5FB',
      backgroundElement: '#FFFFFF',
      backgroundSelected: '#ECE8FD',
      textSecondary: '#5B5A7A',
      tint: '#5B3FE0',
      primary: '#5B3FE0',
      accent: '#5B3FE0',
      accentText: '#4A2FCC',
      onAccent: '#FFFFFF',
      border: '#E3E1F2',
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
      profile: '#1A1446',
      navy: '#1A1446',
      navy2: '#5B3FE0',
      onCalc: '#FFFFFF',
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
      border: '#2A2170',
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
  },
  // «Чертёж 2.0»: те же тёмно-синий и оранжевый, но спокойнее — светлые карточки, цвет в значках.
  B: {
    light: {
      background: '#F6F8FB',
      backgroundSelected: '#EEF2F7',
      border: '#E4E9F0',
      today: '#0E6F68',
      calc: '#0B2545',
      calcSoft: '#FFF1E3',
      onCalc: '#FFFFFF',
      norms: '#1E4FA3',
      chat: '#5B3FE0',
      profile: '#0B2545',
      navy2: '#0B2545',
    },
    dark: {
      calc: '#13315C',
      onCalc: '#FFFFFF',
    },
  },
};

export const Colors: { light: Palette; dark: Palette } =
  THEME_VARIANT === 'current'
    ? BASE_COLORS
    : {
        light: { ...BASE_COLORS.light, ...VARIANT_COLORS[THEME_VARIANT].light },
        dark: { ...BASE_COLORS.dark, ...VARIANT_COLORS[THEME_VARIANT].dark },
      };

/** Разделы приложения и их цвета (шапки, активная вкладка). */
export type Section = 'today' | 'calc' | 'norms' | 'chat' | 'profile';

/** Фон экранов: ровный, без градиента (стиль «Чертёж»). */
export const Gradients = {
  light: [Colors.light.background, Colors.light.background, Colors.light.background],
  dark: [Colors.dark.background, Colors.dark.background, Colors.dark.background],
} as const;

/** Скругления: 8 — чипы и кнопки, 14 — карточки, 22 — плитки и шапки. Вариант A — крупнее. */
export const Radius =
  THEME_VARIANT === 'A'
    ? ({ sm: 10, md: 18, lg: 22, xl: 26, header: 32, pill: 999 } as const)
    : THEME_VARIANT === 'B'
      ? ({ sm: 8, md: 16, lg: 18, xl: 20, header: 24, pill: 999 } as const)
      : ({ sm: 8, md: 14, lg: 18, xl: 22, header: 28, pill: 999 } as const);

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
