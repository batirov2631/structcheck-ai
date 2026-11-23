/**
 * Временный экран-заглушка для вкладок, которые ещё не сделаны.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { TabScreenScroll } from '@/components/tab-screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface PlaceholderScreenProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  text: string;
  /** Цветная шапка раздела над заглушкой (components/section-header.tsx). */
  header?: ReactNode;
}

export function PlaceholderScreen({ icon, title, text, header }: PlaceholderScreenProps) {
  const theme = useTheme();
  return (
    <ThemedView style={styles.container}>
      <TabScreenScroll contentContainerStyle={styles.content} header={header}>
        <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
          <Ionicons name={icon} size={40} color={theme.textSecondary} />
          <ThemedText type="smallBold" style={styles.title}>
            {title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
            {text}
          </ThemedText>
        </ThemedView>
      </TabScreenScroll>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.four, gap: Spacing.three },
  card: {
    padding: Spacing.four,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: { fontSize: 18, lineHeight: 24, textAlign: 'center' },
  text: { textAlign: 'center' },
});
