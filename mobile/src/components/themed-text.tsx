/**
 * Текст приложения: цвет из темы и шрифт Manrope. Насыщенность (fontWeight) превращается
 * в нужное семейство Manrope — так жирный текст на iPhone действительно жирный.
 */

import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { Fonts, fontFamilyFor, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const flat: TextStyle = StyleSheet.flatten([{ color: theme[themeColor ?? 'text'] }, styles[type], style]) ?? {};
  const { fontWeight, fontFamily, ...others } = flat;
  const family = type === 'code' ? fontFamily : (fontFamily ?? fontFamilyFor(fontWeight));
  return <Text style={[others, { fontFamily: family }]} {...rest} />;
}

const styles = StyleSheet.create({
  small: { fontSize: 14, lineHeight: 20, fontWeight: 500 },
  smallBold: { fontSize: 14, lineHeight: 20, fontWeight: 700 },
  default: { fontSize: 16, lineHeight: 24, fontWeight: 500 },
  /** Заголовок экрана. */
  title: { fontSize: 32, lineHeight: 40, fontWeight: 800 },
  /** Подзаголовок, крупная подпись. */
  subtitle: { fontSize: 24, lineHeight: 30, fontWeight: 800 },
  link: { lineHeight: 30, fontSize: 14 },
  linkPrimary: { lineHeight: 30, fontSize: 14, color: '#1D5FBF' },
  code: { fontFamily: Fonts.mono, fontSize: 12 },
});
