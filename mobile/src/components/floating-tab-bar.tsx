/**
 * Плавающая нижняя панель (как в Telegram на iOS 26): овал с отступами от краёв и от низа экрана,
 * содержимое прокручивается под ней. Стекло: iOS 26 — «жидкое стекло», iOS ниже — размытие (expo-blur),
 * веб — backdrop-filter, где он не работает — светлая полупрозрачная заливка (components/glass-surface.tsx).
 * Вкладка: иконка сверху, подпись снизу; выбранная — синяя иконка и подпись на светло-сером овале.
 * На широком экране панель по центру, не шире TAB_BAR_MAX_WIDTH.
 * Овал выбранной вкладки один на всю панель и переезжает к новой вкладке «пружиной»,
 * иконка новой вкладки слегка «пружинит». «Уменьшить движение» — овал сразу на месте.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { GlassSurface } from '@/components/glass-surface';
import { SYSTEM_FONT } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { TAB_BAR_CONTENT_HEIGHT, TAB_BAR_MAX_WIDTH, useTabBarBottomGap } from '@/hooks/use-tab-bar-height';
import { useTheme } from '@/hooks/use-theme';

type IconName = keyof typeof Ionicons.glyphMap;

/** Иконки вкладок: линейная — обычная, залитая — у выбранной (как SF Symbols в iOS). */
export const TAB_ICONS: Record<string, { outline: IconName; filled: IconName }> = {
  home: { outline: 'home-outline', filled: 'home' },
  calc: { outline: 'calculator-outline', filled: 'calculator' },
  norms: { outline: 'book-outline', filled: 'book' },
  chat: { outline: 'sparkles-outline', filled: 'sparkles' },
};

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const [rowWidth, setRowWidth] = useState(0);
  const bottom = useTabBarBottomGap();
  const routes = state.routes.filter((r) => TAB_ICONS[r.name] !== undefined);
  const focusedIndex = Math.max(0, routes.findIndex((r) => r.key === state.routes[state.index]?.key));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <GlassSurface style={[styles.bar, { borderColor: theme.border }]}>
        <View role="tablist" style={styles.row} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
          <SlidingPill index={focusedIndex} count={routes.length} rowWidth={rowWidth} color={theme.fill} />
          {routes.map((route) => {
            const focused = state.routes[state.index]?.key === route.key;
            const { options } = descriptors[route.key];
            const label = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : (options.title ?? route.name);
            const icons = TAB_ICONS[route.name];
            const color = focused ? theme.tint : theme.textSecondary;
            const onPress = () => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) {
                haptic.tick();
                navigateToTab(route.key);
              }
            };
            return (
              <Pressable
                key={route.key}
                role="tab"
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={onPress}
                style={({ pressed }) => [
                  styles.item,
                  // Пока ширина панели не известна (первый кадр) — овал у самой вкладки.
                  focused && rowWidth === 0 && { backgroundColor: theme.fill },
                  pressed && !focused && styles.pressed,
                ]}>
                <TabIcon focused={focused} name={focused ? icons.filled : icons.outline} color={color} />
                <Text numberOfLines={1} allowFontScaling={false} style={[styles.label, { color }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>
    </View>
  );
}

const PILL_SPRING = { damping: 18, stiffness: 220, mass: 0.8 };

/** Общий овал под выбранной вкладкой: переезжает к новой «пружиной». */
function SlidingPill({ index, count, rowWidth, color }: { index: number; count: number; rowWidth: number; color: string }) {
  const reduced = useReducedMotion();
  const itemWidth = count > 0 ? (rowWidth - ROW_PADDING * 2) / count : 0;
  const x = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (itemWidth <= 0) return;
    const target = ROW_PADDING + index * itemWidth;
    // Первый показ и «Уменьшить движение» — сразу на месте.
    if (!placed.current || reduced) {
      x.set(target);
      placed.current = true;
      return;
    }
    x.set(withSpring(target, PILL_SPRING));
  }, [index, itemWidth, reduced, x]);

  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  if (itemWidth <= 0) return null;
  return <Animated.View pointerEvents="none" style={[styles.pill, { width: itemWidth, backgroundColor: color }, animated]} />;
}

/** Иконка вкладки: при выборе коротко сжимается и «пружинит» обратно. */
function TabIcon({ focused, name, color }: { focused: boolean; name: IconName; color: string }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!focused || reduced) return;
    scale.set(withSequence(withTiming(0.82, { duration: 90 }), withSpring(1, { damping: 9, stiffness: 320, mass: 0.6 })));
  }, [focused, reduced, scale]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={animated}>
      <Ionicons name={name} size={23} color={color} />
    </Animated.View>
  );
}

const ROW_PADDING = 5;
const ITEM_HEIGHT = TAB_BAR_CONTENT_HEIGHT - 10;

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    left: 0,
    top: (TAB_BAR_CONTENT_HEIGHT - ITEM_HEIGHT) / 2 - StyleSheet.hairlineWidth,
    height: ITEM_HEIGHT,
    borderRadius: ITEM_HEIGHT / 2,
  },
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: TAB_BAR_MAX_WIDTH,
    height: TAB_BAR_CONTENT_HEIGHT,
    borderRadius: TAB_BAR_CONTENT_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    // Мягкая тень, чтобы панель отделялась от содержимого (не свечение).
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 6px 24px rgba(0, 0, 0, 0.12)' }
      : { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }),
  },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: ROW_PADDING },
  item: {
    flex: 1,
    height: ITEM_HEIGHT,
    borderRadius: ITEM_HEIGHT / 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: { fontSize: 10.5, lineHeight: 13, fontWeight: '600', fontFamily: SYSTEM_FONT },
  pressed: { opacity: 0.6 },
});
