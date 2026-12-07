/**
 * Экран загрузки поверх приложения (стиль «Чертёж»): тёмно-синяя «калька» с сеткой,
 * эмблема, «StructCheck AI» и тонкая оранжевая полоска. Логотип плавно появляется (~0,3 с),
 * держится и растворяется (~0,2 с). При «Уменьшении движения» — без анимации.
 */

import { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useContentWidth } from '@/hooks/use-content-width';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import { Logo } from '@/components/logo';
import { FontFamily, Motion, Spacing } from '@/constants/theme';

const HOLD_MS = 250;
const NAVY = '#0B2545';
const CELL = 26;

export function AppSplash({ onDone }: { onDone: () => void }) {
  const { height } = useWindowDimensions();
  const width = useContentWidth();
  const reduced = useReducedMotion();
  const overlay = useSharedValue(1);
  const logoOpacity = useSharedValue(reduced ? 1 : 0);
  const logoScale = useSharedValue(reduced ? 1 : 0.85);
  const bar = useSharedValue(reduced ? 1 : 0);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.get() }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.get(),
    transform: [{ scale: logoScale.get() }],
  }));
  const barStyle = useAnimatedStyle(() => ({ width: `${bar.get() * 100}%` }));

  useEffect(() => {
    if (reduced) {
      const t = setTimeout(onDone, 350);
      return () => clearTimeout(t);
    }
    logoOpacity.set(withTiming(1, { duration: Motion.slow }));
    logoScale.set(withSpring(1, { damping: 14, stiffness: 180 }));
    bar.set(withTiming(1, { duration: Motion.slow + HOLD_MS }));
    overlay.set(withDelay(Motion.slow + HOLD_MS, withTiming(0, { duration: Motion.base })));
    const t = setTimeout(onDone, Motion.slow + HOLD_MS + Motion.base);
    return () => clearTimeout(t);
    // Запускается один раз при показе.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Сетка «чертежа» на весь экран.
  let grid = '';
  for (let y = CELL; y < height; y += CELL) grid += `M0 ${y}H${width}`;
  for (let x = CELL; x < width; x += CELL) grid += `M${x} 0V${height}`;

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, overlayStyle]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <G stroke="#13315C" strokeWidth={1}>
          <Path d={grid} />
        </G>
      </Svg>
      <Animated.View style={[styles.center, logoStyle]}>
        <Logo size={96} />
        <Text style={styles.title} accessibilityRole="header">
          StructCheck <Text style={styles.ai}>AI</Text>
        </Text>
        <Text style={styles.tagline}>Проверка конструкций по нормам РК</Text>
        <View style={styles.track}>
          <Animated.View style={[styles.bar, barStyle]} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: NAVY },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  title: { color: '#FFFFFF', fontSize: 28, lineHeight: 36, fontFamily: FontFamily[800] },
  ai: { color: '#F59B45' },
  tagline: { color: '#9FB2CB', fontSize: 14, fontFamily: FontFamily[500] },
  track: { width: 120, height: 3, borderRadius: 2, backgroundColor: '#1E3A5F', overflow: 'hidden' },
  bar: { height: 3, backgroundColor: '#F28C28' },
});
