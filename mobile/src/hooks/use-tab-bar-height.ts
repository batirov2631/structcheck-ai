/**
 * Размеры плавающей нижней панели (components/floating-tab-bar.tsx). Панель висит над содержимым,
 * поэтому экраны вкладок добавляют снизу отступ на всю занятую ею высоту.
 * Одна функция и для панели, и для экранов — значения всегда совпадают.
 */

import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Высота самой панели (овал с иконками и подписями). */
export const TAB_BAR_CONTENT_HEIGHT = 62;
/** Наибольшая ширина панели (на широком экране она стоит по центру). */
export const TAB_BAR_MAX_WIDTH = 440;

/** Отступ панели от низа экрана: над полоской «домой» или 12 px, если её нет. */
export function useTabBarBottomGap(): number {
  const insets = useSafeAreaInsets();
  return insets.bottom > 0 ? Math.max(insets.bottom - 8, 8) : 12;
}

/** Сколько места снизу занимает панель вместе с отступом (для прокрутки экранов). */
export function useTabBarHeight(): number {
  return TAB_BAR_CONTENT_HEIGHT + useTabBarBottomGap() + 8;
}
