/**
 * Прокрутка для экранов вкладок. Нижняя панель стеклянная и «плавает» над содержимым,
 * поэтому снизу отступ на её высоту (и ещё на плавающую кнопку, если она есть).
 *  - Без header: сверху отступ на высоту стеклянной шапки вкладки.
 *  - С header (цветная шапка раздела, components/section-header.tsx): системной шапки нет,
 *    цветная шапка идёт первой и прокручивается вместе с содержимым; отступы
 *    contentContainerStyle действуют только на содержимое под ней.
 */

import { useHeaderHeight } from 'expo-router/react-navigation';
import type { ComponentProps, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';

type Props = ComponentProps<typeof ScrollView> & {
  /** Есть плавающая кнопка внизу — добавить место, чтобы она не закрывала последнюю карточку. */
  withFab?: boolean;
  /** Цветная шапка раздела над содержимым. */
  header?: ReactNode;
};

/** Место под плавающей кнопкой: её высота (~50) + отступ над ней, чтобы «+» у последнего дня был виден. */
export const FAB_SPACE = 100;

export function TabScreenScroll({ withFab = false, header, contentContainerStyle, children, ...rest }: Props) {
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useTabBarHeight();
  const bottom = tabBarHeight + Spacing.three + (withFab ? FAB_SPACE : 0);

  if (header) {
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        scrollIndicatorInsets={{ bottom: tabBarHeight }}
        {...rest}
        style={[styles.flex, rest.style]}
        contentContainerStyle={{ paddingBottom: bottom }}>
        {header}
        <View style={[contentContainerStyle, styles.afterHeader]}>{children}</View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      // Отступы считаем сами: шапка вкладок не системная, iOS о ней не знает.
      contentInsetAdjustmentBehavior="never"
      scrollIndicatorInsets={{ top: headerHeight, bottom: tabBarHeight }}
      {...rest}
      style={[styles.flex, rest.style]}
      contentContainerStyle={[contentContainerStyle, { paddingTop: headerHeight + Spacing.three, paddingBottom: bottom }]}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  afterHeader: { paddingTop: Spacing.four },
});
