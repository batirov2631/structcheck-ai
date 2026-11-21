/**
 * Стеклянная поверхность:
 *  - iOS 26+ (isLiquidGlassAvailable) — «жидкое стекло» GlassView (expo-glass-effect);
 *  - iOS ниже 26 — размытие BlurView (expo-blur), материал как у системных панелей;
 *  - Android и веб — полупрозрачная заливка (glassFallback из темы).
 * Всё работает в Expo Go.
 */

import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** Проверяем один раз при запуске: доступность стекла не меняется во время работы. */
const LIQUID_GLASS = Platform.OS === 'ios' && safeIsLiquidGlassAvailable();

function safeIsLiquidGlassAvailable(): boolean {
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

export function hasLiquidGlass(): boolean {
  return LIQUID_GLASS;
}

interface GlassSurfaceProps {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Стекло реагирует на касание (для кнопок) — только iOS 26+. */
  interactive?: boolean;
  /** Тонкая обводка (для плавающих кнопок и карточек). */
  bordered?: boolean;
}

export function GlassSurface({ style, children, interactive = false, bordered = false }: GlassSurfaceProps) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const theme = useTheme();
  const border = bordered ? { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : null;

  if (LIQUID_GLASS) {
    return (
      <GlassView
        style={[style, border]}
        glassEffectStyle="regular"
        isInteractive={interactive}
        colorScheme={scheme}>
        {children}
      </GlassView>
    );
  }

  if (Platform.OS === 'ios') {
    return (
      <BlurView
        style={[styles.clip, style, border]}
        intensity={80}
        tint={scheme === 'dark' ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}>
        {children}
      </BlurView>
    );
  }

  return <View style={[{ backgroundColor: theme.glassFallback }, style, border]}>{children}</View>;
}

const styles = StyleSheet.create({
  // BlurView без overflow: hidden не скругляет углы.
  clip: { overflow: 'hidden' },
});
