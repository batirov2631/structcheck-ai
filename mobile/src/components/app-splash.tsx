/**
 * Экран загрузки поверх приложения: тёмно-синий фон иконки (как системная заставка из app.json —
 * переход незаметен), логотип «Стройка» с названием «StructCheck» и тонкая оранжевая полоска. Логотип плавно появляется (~0,3 с), держится и растворяется
 * (~0,2 с). При «Уменьшении движения» — без анимации.
 */

import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { ICON_BG, ICON_ORANGE } from '@/brand/icon';
import { Logo } from '@/components/logo';
import { Motion, Spacing, SYSTEM_FONT } from '@/constants/theme';

const HOLD_MS = 250;

export function AppSplash({ onDone }: { onDone: () => void }) {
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

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: ICON_BG }, overlayStyle]}>
      <Animated.View style={[styles.center, logoStyle]}>
        <Logo size={160} withTitle />
        <Text style={[styles.tagline, { color: '#C9D1E0' }]}>Проверка конструкций по нормам РК</Text>
        <View style={[styles.track, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
          <Animated.View style={[styles.bar, { backgroundColor: ICON_ORANGE }, barStyle]} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  tagline: { fontSize: 15, fontFamily: SYSTEM_FONT },
  track: { width: 120, height: 3, borderRadius: 2, overflow: 'hidden' },
  bar: { height: 3 },
});
