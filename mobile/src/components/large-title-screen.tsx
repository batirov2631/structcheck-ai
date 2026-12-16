/**
 * Экран вкладки в стиле iOS: крупный заголовок (34) с аватаркой профиля справа. При прокрутке
 * заголовок уезжает вверх, а в верхней полосе плавно появляется маленький заголовок (17) на стекле
 * с тонкой линией снизу — как в системных приложениях iPhone. Одна реализация для iPhone и веба.
 * Снизу — отступ под плавающую панель вкладок.
 * tab — цвет вкладки: слева от заголовка квадратик со значком вкладки, заголовок — цветом вкладки
 * (Главная — синий, Расчёты — оранжевый, Нормы — зелёный, ИИ — фиолетовый).
 */

import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  Extrapolation,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface } from '@/components/glass-surface';
import { TAB_ICONS } from '@/components/floating-tab-bar';
import { HeaderBackButton } from '@/components/header-back-button';
import { IconTile } from '@/components/ios-list';
import { ProfileButton } from '@/components/profile-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useTheme } from '@/hooks/use-theme';

/** Высота верхней полосы с маленьким заголовком (как у навигационной панели iOS). */
export const NAV_BAR_HEIGHT = 44;
/** Сколько прокрутить, чтобы крупный заголовок скрылся и появился маленький. */
const COLLAPSE_AT = 40;

export type TabKey = 'home' | 'calc' | 'norms' | 'chat';

/** Цвет вкладки: заливка значка (fill) и цвет заголовка (text). */
export function useTabAccent(tab: TabKey): { fill: string; text: string; soft: string } {
  const theme = useTheme();
  switch (tab) {
    case 'home':
      return { fill: theme.today, text: theme.todayText, soft: theme.todaySoft };
    case 'calc':
      return { fill: theme.calc, text: theme.calcText, soft: theme.calcSoft };
    case 'norms':
      return { fill: theme.norms, text: theme.normsText, soft: theme.normsSoft };
    case 'chat':
      return { fill: theme.chat, text: theme.chatText, soft: theme.chatSoft };
  }
}

/** Крупный заголовок вкладки: цветной квадратик со значком вкладки и название цветом вкладки. */
/** Заголовок вкладки в её цвете; withIcon={false} — без цветного значка слева (вкладка «ИИ»). */
export function TabTitle({ tab, title, withIcon = true }: { tab: TabKey; title: string; withIcon?: boolean }) {
  const accent = useTabAccent(tab);
  return (
    <View style={styles.tabTitle}>
      {withIcon && <IconTile icon={TAB_ICONS[tab].filled} color={accent.fill} size={34} />}
      <ThemedText type="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.flexShrink, { color: accent.text }]}>
        {title}
      </ThemedText>
    </View>
  );
}

interface LargeTitleScreenProps {
  title: string;
  /** Строка под крупным заголовком (группа, дата). */
  subtitle?: string;
  /** Вкладка — даёт цвет и значок заголовку. */
  tab?: TabKey;
  /** Аватарка профиля справа от заголовка (по умолчанию — есть). */
  withProfile?: boolean;
  /** Кнопка «‹ Назад» в верхней полосе (для экранов вне вкладок, например «Профиль»). */
  withBack?: boolean;
  /** Под заголовком, но над прокручиваемым содержимым не фиксируется — прокручивается вместе с ним. */
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  automaticallyAdjustKeyboardInsets?: boolean;
}

export function LargeTitleScreen({
  title,
  subtitle,
  tab,
  withProfile = true,
  withBack = false,
  children,
  contentContainerStyle,
  keyboardShouldPersistTaps,
  automaticallyAdjustKeyboardInsets,
}: LargeTitleScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useTabBarHeight();
  const scrollY = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  // Маленький заголовок и стекло полосы появляются, когда крупный заголовок уехал под неё.
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [COLLAPSE_AT - 16, COLLAPSE_AT], [0, 1], Extrapolation.CLAMP),
  }));
  // Потянули вниз — крупный заголовок чуть увеличивается, как в iOS.
  const titleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(scrollY.value, [-120, 0], [1.08, 1], Extrapolation.CLAMP) }],
  }));

  const top = insets.top + NAV_BAR_HEIGHT;

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        automaticallyAdjustKeyboardInsets={automaticallyAdjustKeyboardInsets}
        scrollIndicatorInsets={{ top: NAV_BAR_HEIGHT, bottom: tabBarHeight }}
        style={styles.flex}
        contentContainerStyle={{ paddingTop: top, paddingBottom: tabBarHeight + Spacing.three }}>
        <View style={styles.titleRow}>
          <Animated.View style={[styles.flex, styles.titleOrigin, titleStyle]}>
            {tab ? (
              <TabTitle tab={tab} title={title} />
            ) : (
              <ThemedText type="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
                {title}
              </ThemedText>
            )}
            {subtitle ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {subtitle}
              </ThemedText>
            ) : null}
          </Animated.View>
          {withProfile && <ProfileButton />}
        </View>
        <View style={[styles.content, contentContainerStyle]}>{children}</View>
      </Animated.ScrollView>

      {/* Верхняя полоса: стекло и маленький заголовок появляются при прокрутке. */}
      <View pointerEvents="none" style={[styles.bar, { height: top }]}>
        <Animated.View style={[StyleSheet.absoluteFill, barStyle]}>
          <GlassSurface style={StyleSheet.absoluteFill} />
          <View style={[styles.hairline, { backgroundColor: theme.separator }]} />
        </Animated.View>
        <Animated.View style={[styles.smallTitle, { top: insets.top }, barStyle]}>
          <ThemedText style={styles.smallTitleText} numberOfLines={1}>
            {title}
          </ThemedText>
        </Animated.View>
      </View>
      {withBack && (
        <View style={[styles.back, { top: insets.top }]}>
          <HeaderBackButton />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  tabTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: 20,
    paddingBottom: Spacing.two,
  },
  titleOrigin: { transformOrigin: 'left center' },
  content: { paddingHorizontal: Spacing.three, gap: Spacing.four, paddingTop: Spacing.two },
  bar: { position: 'absolute', left: 0, right: 0, top: 0 },
  hairline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  smallTitle: { position: 'absolute', left: 60, right: 60, height: NAV_BAR_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', left: 16, height: NAV_BAR_HEIGHT, justifyContent: 'center' },
  smallTitleText: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
});
