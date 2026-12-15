/**
 * Раскрывающийся блок «Дополнительно: другие специальности» для «Расчётов» и «Норм» (в стиле iOS:
 * ячейка со стрелкой, раскрытое содержимое — ниже). По умолчанию свёрнут; состояние не запоминается
 * (решение автора 2026-12-15).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';

export function ExtraBlock({
  open,
  onToggle,
  subtitle,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  /** Что внутри: «РПЗС · 1 функция». */
  subtitle: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Дополнительно: другие специальности. ${subtitle}`}
        onPress={() => {
          haptic.tick();
          onToggle();
        }}
        style={({ pressed }) => [
          styles.header,
          { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
        ]}>
        <Ionicons name="layers-outline" size={22} color={theme.icon} style={styles.icon} />
        <View style={styles.flex}>
          <ThemedText style={styles.title}>Дополнительно: другие специальности</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.subtitle}>
            {subtitle}
          </ThemedText>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textSecondary} />
      </Pressable>
      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

/** Заголовок специальности внутри блока: «РПЗС» (серый, как заголовок группы ячеек). */
export function ExtraHeading({ children }: { children: ReactNode }) {
  return (
    <ThemedText themeColor="textSecondary" style={styles.heading}>
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11, borderRadius: Radius.md },
  icon: { width: 26, textAlign: 'center' },
  flex: { flex: 1, gap: 1 },
  title: { fontSize: 17, lineHeight: 22 },
  subtitle: { fontSize: 13, lineHeight: 18 },
  body: { gap: Spacing.three },
  heading: { paddingHorizontal: 16, textTransform: 'uppercase', letterSpacing: 0.2, fontSize: 13, lineHeight: 18 },
});
