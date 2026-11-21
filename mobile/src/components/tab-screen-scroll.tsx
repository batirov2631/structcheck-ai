/**
 * Прокрутка для экранов вкладок. Шапка и нижняя панель здесь стеклянные и «плавают»
 * над содержимым, поэтому сверху отступ на высоту шапки, снизу — на высоту панели
 * (и ещё на плавающую кнопку, если она есть). Содержимое прокручивается под стеклом.
 */

import { useHeaderHeight } from 'expo-router/react-navigation';
import type { ComponentProps } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';

type Props = ComponentProps<typeof ScrollView> & {
  /** Есть плавающая кнопка внизу — добавить место, чтобы она не закрывала последнюю карточку. */
  withFab?: boolean;
};

/** Место под плавающей кнопкой: её высота (~50) + отступ над ней, чтобы «+» у последнего дня был виден. */
export const FAB_SPACE = 100;

export function TabScreenScroll({ withFab = false, contentContainerStyle, ...rest }: Props) {
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useTabBarHeight();
  const bottom = tabBarHeight + Spacing.three + (withFab ? FAB_SPACE : 0);

  return (
    <ScrollView
      // Отступы считаем сами: шапка вкладок не системная, iOS о ней не знает.
      contentInsetAdjustmentBehavior="never"
      scrollIndicatorInsets={{ top: headerHeight, bottom: tabBarHeight }}
      {...rest}
      style={[styles.flex, rest.style]}
      contentContainerStyle={[contentContainerStyle, { paddingTop: headerHeight + Spacing.three, paddingBottom: bottom }]}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
