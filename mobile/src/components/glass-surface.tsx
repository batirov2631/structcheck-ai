/**
 * Стеклянная поверхность:
 *  - iOS 26+ (isLiquidGlassAvailable) — «жидкое стекло» GlassView (expo-glass-effect);
 *  - iOS ниже 26 — размытие BlurView (expo-blur), материал как у системных панелей;
 *  - веб — полупрозрачная заливка с размытием (backdrop-filter), если браузер его умеет;
 *  - Android и браузеры без backdrop-filter — почти непрозрачная заливка (glassFallback из темы).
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

/** Умеет ли браузер размывать то, что под элементом. */
const WEB_BLUR =
  Platform.OS === 'web' &&
  typeof CSS !== 'undefined' &&
  (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'));

const WEB_GLASS = {
  light: 'rgba(255, 255, 255, 0.72)',
  dark: 'rgba(30, 30, 30, 0.72)',
} as const;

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

  if (WEB_BLUR) {
    const blur = {
      backgroundColor: WEB_GLASS[scheme],
      backdropFilter: 'blur(20px) saturate(180%)',
      WebkitBackdropFilter: 'blur(20px) saturate(180%)',
    } as unknown as ViewStyle;
    return <View style={[blur, style, border]}>{children}</View>;
  }

  return <View style={[{ backgroundColor: theme.glassFallback }, style, border]}>{children}</View>;
}

const styles = StyleSheet.create({
  // BlurView без overflow: hidden не скругляет углы.
  clip: { overflow: 'hidden' },
});
