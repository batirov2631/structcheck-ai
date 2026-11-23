/**
 * Кнопка «‹ Назад» для шапки экрана. Рисуем свою, а не системную,
 * чтобы она была видна всегда и могла спрашивать подтверждение.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { goBackOr } from '@/navigation/safe-nav';

interface HeaderBackButtonProps {
  /** Что делать по нажатию. По умолчанию — вернуться на предыдущий экран (если некуда — на стартовый). */
  onPress?: () => void;
}

export function HeaderBackButton({ onPress }: HeaderBackButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Назад"
      hitSlop={12}
      onPress={onPress ?? (() => goBackOr(router, '/'))}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Ionicons name="chevron-back" size={26} color={theme.tint} />
      <Text style={[styles.label, { color: theme.tint }]}>Назад</Text>
    </Pressable>
  );
}

/** Готовые настройки шапки: кнопка «Назад» вместо системной. */
export const withBackButton = {
  headerLeft: () => <HeaderBackButton />,
} as const;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginLeft: -6, paddingRight: 6 },
  label: { fontSize: 17 },
  pressed: { opacity: 0.5 },
});
