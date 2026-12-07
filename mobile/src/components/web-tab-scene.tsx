/**
 * Обёртка экрана вкладки для веба: неактивная вкладка не показывается (display: none).
 *
 * Почему: в браузере нижние вкладки рисуют все открытые экраны друг над другом на весь экран, а неактивные
 * только отодвигают назад (zIndex: -1). Фон наших экранов прозрачный (под ним градиент приложения),
 * поэтому задние вкладки просвечивали: поверх «Пар» были видны ИИ-чат, «Нормы» и оранжевая шапка «Расчётов».
 * Раньше их гасила анимация растворения, но при выключенной анимации в Windows («Уменьшить движение»)
 * или прерванной анимации экраны накладывались.
 * На iPhone неактивные экраны прячет сама навигация (react-native-screens) — там обёртка не нужна.
 */

import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

export function WebTabScene({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  return <View style={[styles.fill, !focused && styles.hidden]}>{children}</View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
});
