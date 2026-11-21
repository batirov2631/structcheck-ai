/**
 * Высота нижней панели вкладок. Панель «плавает» над содержимым (стекло),
 * поэтому экраны вкладок добавляют снизу отступ ровно на эту высоту.
 * Одна функция и для панели (tabBarStyle.height), и для экранов — значения всегда совпадают.
 */

import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Высота самих иконок с подписями (без полоски «домой» снизу). */
export const TAB_BAR_CONTENT_HEIGHT = 54;

export function useTabBarHeight(): number {
  const insets = useSafeAreaInsets();
  return TAB_BAR_CONTENT_HEIGHT + insets.bottom;
}
