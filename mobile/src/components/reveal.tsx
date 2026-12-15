/**
 * Анимации ключевых мест (react-native-reanimated):
 *
 *  Reveal      — появление: проявление + сдвиг (dx/dy) + лёгкое увеличение (scaleFrom), с задержкой.
 *                Чтобы проиграть заново (новый день, новый ответ), родитель меняет key.
 *  GrowBar     — полоса, заполняется от 0 до значения (600 мс, замедление к концу).
 *  CountUp     — число «досчитывается» от 0 до значения за те же 600 мс.
 *  TypingDots  — три «прыгающие» точки, пока ИИ готовит ответ.
 *  ScanLine    — линия, проходящая по фото сверху вниз, пока ИИ распознаёт.
 *
 * Все анимации меняют только прозрачность и transform/ширину через общие значения Reanimated —
 * считаются вне JS-потока, работают и в вебе, ничего не блокируют: нажимать можно сразу.
 * «Уменьшить движение» (iPhone: Универсальный доступ → Движение; в браузере — prefers-reduced-motion):
 * сразу конечное состояние, точки и линия стоят на месте.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Motion } from '@/constants/theme';
import { countUpValue, FILL_MS } from '@/motion/timing';

const EASE_OUT = Easing.out(Easing.cubic);

// ---- появление ----

interface RevealProps {
  delay?: number;
  /** Откуда приезжает: dx > 0 — справа, dy > 0 — снизу. */
  dx?: number;
  dy?: number;
  /** Начальный масштаб (0.96 — «вырастает»). */
  scaleFrom?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function Reveal({ delay = 0, dx = 0, dy = 8, scaleFrom = 1, duration = Motion.base, style, children }: RevealProps) {
  const reduced = useReducedMotion();
  // Начальные значения — уже в первом кадре, без вспышки конечного вида.
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.set(1);
      return;
    }
    progress.set(withDelay(delay, withTiming(1, { duration, easing: EASE_OUT })));
    return () => cancelAnimation(progress);
    // Проигрывается один раз при появлении; заново — через новый key у родителя.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animated = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p,
      transform: [
        { translateX: dx * (1 - p) },
        { translateY: dy * (1 - p) },
        { scale: scaleFrom + (1 - scaleFrom) * p },
      ],
    };
  });

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

// ---- полоса ----

interface GrowBarProps {
  /** Ширина заполнения, 0–100. */
  width: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  delay?: number;
}

export function GrowBar({ width, color, style, delay = 0 }: GrowBarProps) {
  const reduced = useReducedMotion();
  const w = useSharedValue(reduced ? width : 0);

  useEffect(() => {
    if (reduced) {
      w.set(width);
      return;
    }
    w.set(withDelay(delay, withTiming(width, { duration: FILL_MS, easing: EASE_OUT })));
    return () => cancelAnimation(w);
  }, [width, reduced, delay, w]);

  const animated = useAnimatedStyle(() => ({ width: `${w.get()}%` }));
  return <Animated.View style={[style, { backgroundColor: color }, animated]} />;
}

// ---- досчёт числа ----

/** Число от 0 до value за FILL_MS. Возвращает текущее значение для показа. */
export function useCountUp(value: number, delay = 0): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      setShown(value);
      return;
    }
    let frame = 0;
    let start: number | null = null;
    const step = (now: number) => {
      if (start === null) start = now + delay;
      const elapsed = now - start;
      const next = countUpValue(value, elapsed);
      setShown(next);
      if (elapsed < FILL_MS) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced, delay]);

  return shown;
}

// ---- три точки ----

interface TypingDotsProps {
  color: string;
  size?: number;
}

export function TypingDots({ color, size = 7 }: TypingDotsProps) {
  return (
    <View style={styles.dots} accessible accessibilityLabel="ИИ готовит ответ">
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} color={color} size={size} />
      ))}
    </View>
  );
}

function Dot({ index, color, size }: { index: number; color: string; size: number }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    y.set(
      withDelay(
        index * 140,
        withRepeat(
          withSequence(
            withTiming(-size * 0.7, { duration: 260, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }),
            withTiming(0, { duration: 180 }),
          ),
          -1,
        ),
      ),
    );
    return () => cancelAnimation(y);
  }, [index, reduced, size, y]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: y.get() }],
    opacity: 0.45 + (-y.get() / (size * 0.7)) * 0.55,
  }));

  return (
    <Animated.View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
        reduced ? { opacity: 0.7 } : animated,
      ]}
    />
  );
}

// ---- сканирующая линия ----

interface ScanLineProps {
  color: string;
  /** Высота области, по которой проходит линия. */
  height: number;
}

/** Ставится поверх фото (position: absolute на всю площадь). */
export function ScanLine({ color, height }: ScanLineProps) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);

  useEffect(() => {
    if (reduced || height <= 0) return;
    y.set(0);
    y.set(withRepeat(withTiming(height, { duration: 1600, easing: Easing.inOut(Easing.quad) }), -1, false));
    return () => cancelAnimation(y);
  }, [height, reduced, y]);

  const line = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  if (reduced) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: 0.08 }]} />;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scanClip]}>
      <Animated.View style={[styles.scanBand, line]}>
        {/* «Шлейф» над линией — без градиентов: три полосы с убывающей прозрачностью. */}
        <View style={[styles.trail, { backgroundColor: color, opacity: 0.06 }]} />
        <View style={[styles.trail, { backgroundColor: color, opacity: 0.12 }]} />
        <View style={[styles.trail, { backgroundColor: color, opacity: 0.2 }]} />
        <View style={[styles.line, { backgroundColor: color, shadowColor: color }]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 20, paddingHorizontal: 2 },
  scanClip: { overflow: 'hidden' },
  // Полоса стоит над верхним краем и съезжает вниз: линия — внизу полосы.
  scanBand: { position: 'absolute', left: 0, right: 0, top: -36 },
  trail: { height: 11 },
  line: { height: 3, shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
});
