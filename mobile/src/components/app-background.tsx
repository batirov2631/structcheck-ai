/**
 * Мягкий градиентный фон под всем приложением — чтобы стекло было видно.
 * Цвета — Gradients из темы (свои для светлой и тёмной).
 * В вебе на широком экране приложение — колонка по центру (не больше WEB_MAX_WIDTH): так оно выглядит
 * как приложение, а не растянутый на 1920 px сайт. Нижняя панель, кнопки «+» и баннеры с
 * position: absolute остаются внутри колонки.
 */

import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, useColorScheme, View } from 'react-native';

import { Colors, Gradients } from '@/constants/theme';
import { WEB_MAX_WIDTH } from '@/hooks/use-content-width';

export function AppBackground({ children }: { children: ReactNode }) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return (
    <View style={styles.root}>
      <LinearGradient
        colors={Gradients[scheme]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {Platform.OS === 'web' ? (
        <View style={[styles.webColumn, { borderColor: Colors[scheme].border }]}>{children}</View>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  webColumn: {
    flex: 1,
    width: '100%',
    maxWidth: WEB_MAX_WIDTH,
    alignSelf: 'center',
    // Всё, что шире колонки (сетка шапки, заставка), обрезается по её краю.
    overflow: 'hidden',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
});
