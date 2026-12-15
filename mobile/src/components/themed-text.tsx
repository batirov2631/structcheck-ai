/**
 * Текст приложения: цвет из темы и системный шрифт (на iPhone — San Francisco).
 * Насыщенность — обычный fontWeight; самые жирные (800–900) приводим к 700, как у системных заголовков iOS.
 */

import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { Fonts, SYSTEM_FONT, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

function normalizeWeight(weight: TextStyle['fontWeight']): TextStyle['fontWeight'] {
  if (weight === undefined) return undefined;
  const n = weight === 'bold' ? 700 : weight === 'normal' ? 400 : Number(weight);
  if (Number.isNaN(n)) return weight;
  return String(Math.min(n, 700)) as TextStyle['fontWeight'];
}

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const base: TextStyle = { color: type === 'linkPrimary' ? theme.tint : theme[themeColor ?? 'text'] };
  const flat: TextStyle = StyleSheet.flatten([base, styles[type], style]) ?? {};
  const { fontWeight, fontFamily, ...others } = flat;
  const family = type === 'code' ? fontFamily : (fontFamily ?? SYSTEM_FONT);
  return <Text style={[others, { fontFamily: family, fontWeight: normalizeWeight(fontWeight) }]} {...rest} />;
}

const styles = StyleSheet.create({
  small: { fontSize: 15, lineHeight: 20, fontWeight: 400 },
  smallBold: { fontSize: 15, lineHeight: 20, fontWeight: 600 },
  default: { fontSize: 17, lineHeight: 22, fontWeight: 400 },
  /** Заголовок экрана (как крупный заголовок iOS). */
  title: { fontSize: 34, lineHeight: 41, fontWeight: 700 },
  /** Подзаголовок, крупная подпись. */
  subtitle: { fontSize: 22, lineHeight: 28, fontWeight: 700 },
  link: { lineHeight: 30, fontSize: 15 },
  linkPrimary: { lineHeight: 30, fontSize: 15 },
  code: { fontFamily: Fonts.mono, fontSize: 12 },
});
