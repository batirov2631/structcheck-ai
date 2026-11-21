/**
 * Мягкий градиентный фон под всем приложением — чтобы стекло было видно.
 * Цвета — Gradients из темы (свои для светлой и тёмной).
 */

import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';

import { Gradients } from '@/constants/theme';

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
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
