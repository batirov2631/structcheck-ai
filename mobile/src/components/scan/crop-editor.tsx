/**
 * Обрезка страницы: фото на весь экран, рамка с 4 уголками — тянем пальцем.
 * Затемнение снаружи рамки показывает, что отрежется. Результат — доли 0…1 (CropRect).
 */

import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { clampCrop, type CropRect } from '@/scan/pages';

interface CropEditorProps {
  visible: boolean;
  image: { uri: string; width: number; height: number } | null;
  initial: CropRect | null;
  onCancel: () => void;
  onDone: (crop: CropRect | null) => void;
}

const HANDLE = 34;
const MIN_FRACTION = 0.08;

export function CropEditor({ visible, image, initial, onCancel, onDone }: CropEditorProps) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);

  // Где на экране лежит вписанная картинка.
  const fit = (() => {
    if (!box || !image) return null;
    const scale = Math.min(box.w / image.width, box.h / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    return { w, h, x: (box.w - w) / 2, y: (box.h - h) / 2 };
  })();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onCancel}>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaView style={styles.root}>
          <View style={styles.toolbar}>
            <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={10}>
              <ThemedText style={styles.toolbarText}>Отмена</ThemedText>
            </Pressable>
            <ThemedText type="smallBold" style={styles.toolbarTitle}>
              Обрезка
            </ThemedText>
            <View style={styles.placeholder} />
          </View>

          <View style={styles.stage} onLayout={(e: LayoutChangeEvent) =>
              setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
            }>
            {image && fit && (
              <CropArea key={`${image.uri}-${fit.w}`} image={image} fit={fit} initial={initial} onDone={onDone} />
            )}
          </View>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

function CropArea({
  image,
  fit,
  initial,
  onDone,
}: {
  image: { uri: string };
  fit: { w: number; h: number; x: number; y: number };
  initial: CropRect | null;
  onDone: (crop: CropRect | null) => void;
}) {
  const start = initial ?? { x: 0, y: 0, w: 1, h: 1 };
  // Края рамки в точках экрана внутри вписанной картинки.
  const left = useSharedValue(start.x * fit.w);
  const top = useSharedValue(start.y * fit.h);
  const right = useSharedValue((start.x + start.w) * fit.w);
  const bottom = useSharedValue((start.y + start.h) * fit.h);

  const minW = fit.w * MIN_FRACTION;
  const minH = fit.h * MIN_FRACTION;

  function corner(hx: SharedValue<number>, vy: SharedValue<number>, isLeft: boolean, isTop: boolean) {
    const origin = { x: 0, y: 0 };
    return Gesture.Pan()
      .runOnJS(true)
      .onStart(() => {
        origin.x = hx.get();
        origin.y = vy.get();
      })
      .onUpdate((e) => {
        const nx = origin.x + e.translationX;
        const ny = origin.y + e.translationY;
        hx.set(isLeft ? Math.max(0, Math.min(right.get() - minW, nx)) : Math.min(fit.w, Math.max(left.get() + minW, nx)));
        vy.set(isTop ? Math.max(0, Math.min(bottom.get() - minH, ny)) : Math.min(fit.h, Math.max(top.get() + minH, ny)));
      });
  }

  const frame = useAnimatedStyle(() => ({
    left: left.get(),
    top: top.get(),
    width: right.get() - left.get(),
    height: bottom.get() - top.get(),
  }));
  // Затемнение снаружи рамки — четыре полосы.
  const shadeTop = useAnimatedStyle(() => ({ left: 0, right: 0, top: 0, height: top.get() }));
  const shadeBottom = useAnimatedStyle(() => ({ left: 0, right: 0, top: bottom.get(), bottom: 0 }));
  const shadeLeft = useAnimatedStyle(() => ({ left: 0, width: left.get(), top: top.get(), height: bottom.get() - top.get() }));
  const shadeRight = useAnimatedStyle(() => ({
    left: right.get(),
    right: 0,
    top: top.get(),
    height: bottom.get() - top.get(),
  }));

  const handles: [SharedValue<number>, SharedValue<number>, boolean, boolean, string][] = [
    [left, top, true, true, 'левый верхний'],
    [right, top, false, true, 'правый верхний'],
    [left, bottom, true, false, 'левый нижний'],
    [right, bottom, false, false, 'правый нижний'],
  ];

  function finish() {
    const crop = clampCrop({
      x: left.get() / fit.w,
      y: top.get() / fit.h,
      w: (right.get() - left.get()) / fit.w,
      h: (bottom.get() - top.get()) / fit.h,
    });
    onDone(crop);
  }

  function reset() {
    left.set(0);
    top.set(0);
    right.set(fit.w);
    bottom.set(fit.h);
  }

  return (
    <>
      <View style={[styles.imageBox, { left: fit.x, top: fit.y, width: fit.w, height: fit.h }]}>
        <Image source={{ uri: image.uri }} style={StyleSheet.absoluteFill} resizeMode="stretch" />
        {[shadeTop, shadeBottom, shadeLeft, shadeRight].map((s, i) => (
          <Animated.View key={i} pointerEvents="none" style={[styles.shade, s]} />
        ))}
        <Animated.View pointerEvents="none" style={[styles.frame, frame]} />
        {handles.map(([hx, vy, isLeft, isTop, label]) => (
          <Handle key={label} hx={hx} vy={vy} gesture={corner(hx, vy, isLeft, isTop)} label={label} />
        ))}
      </View>

      <View style={styles.bottomBar}>
        <Pressable accessibilityRole="button" onPress={reset} hitSlop={10}>
          <ThemedText style={styles.toolbarText}>Сбросить</ThemedText>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={finish} style={styles.doneButton}>
          <ThemedText type="smallBold" style={styles.doneText}>
            Готово
          </ThemedText>
        </Pressable>
      </View>
    </>
  );
}

function Handle({
  hx,
  vy,
  gesture,
  label,
}: {
  hx: SharedValue<number>;
  vy: SharedValue<number>;
  gesture: ReturnType<typeof Gesture.Pan>;
  label: string;
}) {
  const style = useAnimatedStyle(() => ({ left: hx.get() - HANDLE / 2, top: vy.get() - HANDLE / 2 }));
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View accessibilityLabel={`Уголок рамки: ${label}`} style={[styles.handle, style]}>
        <View style={styles.handleDot} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  toolbarText: { color: '#ffffff', fontSize: 17 },
  toolbarTitle: { color: '#ffffff', fontSize: 17 },
  placeholder: { width: 60 },
  stage: { flex: 1, margin: Spacing.four },
  imageBox: { position: 'absolute' },
  shade: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.55)' },
  frame: { position: 'absolute', borderWidth: 2, borderColor: '#ffffff' },
  handle: {
    position: 'absolute',
    width: HANDLE,
    height: HANDLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#2563EB',
  },
  bottomBar: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    bottom: -Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  doneButton: { backgroundColor: '#2563EB', paddingVertical: Spacing.two, paddingHorizontal: Spacing.four, borderRadius: 999 },
  doneText: { color: '#ffffff', fontSize: 16 },
});
