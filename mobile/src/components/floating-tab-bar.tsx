/**
 * Плавающая нижняя панель (как в Telegram на iOS 26): овал с отступами от краёв и от низа экрана,
 * содержимое прокручивается под ней. Стекло: iOS 26 — «жидкое стекло», iOS ниже — размытие (expo-blur),
 * веб — backdrop-filter, где он не работает — светлая полупрозрачная заливка (components/glass-surface.tsx).
 * Вкладка: иконка сверху, подпись снизу; выбранная — синяя иконка и подпись на светло-сером овале.
 * На широком экране панель по центру, не шире TAB_BAR_MAX_WIDTH.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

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
  const bottom = useTabBarBottomGap();
  const routes = state.routes.filter((r) => TAB_ICONS[r.name] !== undefined);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <GlassSurface style={[styles.bar, { borderColor: theme.border }]}>
        <View role="tablist" style={styles.row}>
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
                  focused && { backgroundColor: theme.fill },
                  pressed && !focused && styles.pressed,
                ]}>
                <Ionicons name={focused ? icons.filled : icons.outline} size={23} color={color} />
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

const styles = StyleSheet.create({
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
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5 },
  item: {
    flex: 1,
    height: TAB_BAR_CONTENT_HEIGHT - 10,
    borderRadius: (TAB_BAR_CONTENT_HEIGHT - 10) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: { fontSize: 10.5, lineHeight: 13, fontWeight: '600', fontFamily: SYSTEM_FONT },
  pressed: { opacity: 0.6 },
});
