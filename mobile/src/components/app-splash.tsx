/**
 * Экран загрузки поверх приложения: логотип на градиенте плавно появляется
 * (~0,3 с), держится и растворяется (~0,2 с). Всего ~0,7 с.
 * При «Уменьшении движения» — без анимации, логотип виден коротко и исчезает.
 */

import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Logo } from '@/components/logo';
import { ThemedText } from '@/components/themed-text';
import { Gradients, Motion, Spacing } from '@/constants/theme';

const HOLD_MS = 200;

export function AppSplash({ onDone }: { onDone: () => void }) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const reduced = useReducedMotion();
  const overlay = useSharedValue(1);
  const logoOpacity = useSharedValue(reduced ? 1 : 0);
  const logoScale = useSharedValue(reduced ? 1 : 0.85);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.get() }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.get(),
    transform: [{ scale: logoScale.get() }],
  }));

  useEffect(() => {
    if (reduced) {
      const t = setTimeout(onDone, 350);
      return () => clearTimeout(t);
    }
    logoOpacity.set(withTiming(1, { duration: Motion.slow }));
    logoScale.set(withSpring(1, { damping: 14, stiffness: 180 }));
    overlay.set(withDelay(Motion.slow + HOLD_MS, withTiming(0, { duration: Motion.base })));
    const t = setTimeout(onDone, Motion.slow + HOLD_MS + Motion.base);
    return () => clearTimeout(t);
    // Запускается один раз при показе.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, overlayStyle]}>
      <LinearGradient colors={Gradients[scheme]} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.center, logoStyle]}>
        <Logo size={96} />
        <ThemedText type="subtitle" style={styles.title}>
          StructCheck AI
        </ThemedText>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  title: { fontSize: 28, lineHeight: 36 },
});
