/**
 * Раскрывающийся блок «Дополнительно: другие специальности» для «Расчётов» и «Норм».
 * По умолчанию свёрнут; состояние не запоминается (решение автора 2026-12-15).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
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
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Дополнительно: другие специальности. ${subtitle}`}
        onPress={() => {
          haptic.tick();
          onToggle();
        }}>
        <ThemedView type="backgroundElement" style={[styles.header, { borderColor: theme.border }]}>
          <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
            <Ionicons name="layers-outline" size={20} color={theme.tint} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold" style={styles.title}>
              Дополнительно: другие специальности
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {subtitle}
            </ThemedText>
          </View>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.textSecondary} />
        </ThemedView>
      </PressableScale>
      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

/** Заголовок специальности внутри блока: «РПЗС». */
export function ExtraHeading({ children }: { children: ReactNode }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.heading}>
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  title: { fontSize: 15 },
  body: { gap: Spacing.two },
  heading: { marginTop: Spacing.one, textTransform: 'uppercase', letterSpacing: 0.6, fontSize: 12 },
});
