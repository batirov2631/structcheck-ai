/**
 * Анимации приложения (react-native-reanimated). Все — короткие (до 300 мс, см. Motion в теме).
 * Если в iPhone включено «Уменьшение движения» (useReducedMotion), анимаций нет:
 * элементы появляются сразу, кнопки не «пружинят».
 *
 *  FadeInItem     — плавное появление карточки/строки списка (со сдвигом снизу), плавное удаление
 *                   и перестановка;
 *  PressableScale — кнопка, которая слегка уменьшается при нажатии («пружина»);
 *  AnimatedCheck  — кружок-галочка для дел, дедлайнов и чек-листа.
 *
 * Веб-версия: анимации появления/перестановки (entering/exiting/layout) выключены. Reanimated в браузере
 * на время такой анимации ставит элементы в абсолютную позицию — кнопки «прыгали» и наезжали на соседей
 * (экран «Аватар», сообщения чата). В вебе FadeInItem — обычный View, PressableScale — Pressable без пружины.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, type ReactNode } from 'react';
import { Platform, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Motion } from '@/constants/theme';

/** Задержка между соседними элементами и предел — чтобы длинные списки не «ехали» долго. */
const STAGGER_MS = 30;
const MAX_STAGGERED = 8;

// ---- появление элементов ----

interface FadeInItemProps {
  /** Порядковый номер в списке — для небольшой задержки «лесенкой». */
  index?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const IS_WEB = Platform.OS === 'web';

export function FadeInItem({ index = 0, style, children }: FadeInItemProps) {
  const reduced = useReducedMotion();
  if (IS_WEB) return <View style={style}>{children}</View>;
  if (reduced) return <Animated.View style={style}>{children}</Animated.View>;
  return (
    <Animated.View
      style={style}
      entering={FadeInDown.duration(Motion.base)
        .delay(Math.min(index, MAX_STAGGERED) * STAGGER_MS)
        .withInitialValues({ transform: [{ translateY: 12 }] })
        .reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(Motion.fast).reduceMotion(ReduceMotion.System)}
      layout={LinearTransition.duration(Motion.base).reduceMotion(ReduceMotion.System)}>
      {children}
    </Animated.View>
  );
}

// ---- кнопка-«пружина» ----

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** До какого размера сжимать при нажатии. */
  scaleTo?: number;
};

const SPRING = { damping: 20, stiffness: 400, mass: 0.6 };

export function PressableScale(props: PressableScaleProps) {
  if (IS_WEB) {
    const { style, scaleTo: _scaleTo, disabled, ...rest } = props;
    return (
      <Pressable
        {...rest}
        disabled={disabled}
        style={({ pressed }) => [style, disabled && { opacity: 0.5 }, pressed && !disabled && { opacity: 0.75 }]}
      />
    );
  }
  return <NativePressableScale {...props} />;
}

function NativePressableScale({ style, scaleTo = 0.97, onPressIn, onPressOut, disabled, ...rest }: PressableScaleProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!reduced) scale.set(withSpring(scaleTo, SPRING));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reduced) scale.set(withSpring(1, SPRING));
        onPressOut?.(e);
      }}
      style={[style, animated, disabled && { opacity: 0.5 }]}
    />
  );
}

// ---- галочка ----

interface AnimatedCheckProps {
  checked: boolean;
  size?: number;
  checkedColor: string;
  uncheckedColor: string;
}

/** Кружок, который «пружинит» при отметке; галочка проявляется. Всего около 230 мс. */
export function AnimatedCheck({ checked, size = 26, checkedColor, uncheckedColor }: AnimatedCheckProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const isFirstRender = useRef(true);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  useEffect(() => {
    // Анимация — только при изменении, не при первом показе.
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (reduced) return;
    scale.set(
      withSequence(
        withTiming(0.8, { duration: 80 }),
        withSpring(1, { damping: 12, stiffness: 420, mass: 0.6 }),
      ),
    );
  }, [checked, reduced, scale]);

  return (
    <Animated.View style={animated}>
      <Animated.View
        key={checked ? 'on' : 'off'}
        entering={reduced ? undefined : FadeIn.duration(Motion.fast).reduceMotion(ReduceMotion.System)}>
        <Ionicons
          name={checked ? 'checkmark-circle' : 'ellipse-outline'}
          size={size}
          color={checked ? checkedColor : uncheckedColor}
        />
      </Animated.View>
    </Animated.View>
  );
}
