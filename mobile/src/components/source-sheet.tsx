/**
 * Текст найденного фрагмента нормы — источник ответа ИИ-чата. Открывается по нажатию на плашку
 * «СП РК EN 1993-1-1, п. 6.2.3» под ответом.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ChatSource } from '@/chat/client';

/** Плашки источников под ответом. */
export function SourceChips({ sources, onOpen }: { sources: readonly ChatSource[]; onOpen: (s: ChatSource) => void }) {
  const theme = useTheme();
  if (sources.length === 0) return null;
  return (
    <View style={styles.chipsBlock}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.caption}>
        ИСТОЧНИКИ
      </ThemedText>
      {sources.map((s, i) => (
        <Pressable
          key={`${s.label}-${i}`}
          accessibilityRole="button"
          accessibilityHint="Показать текст пункта нормы"
          onPress={() => onOpen(s)}
          style={({ pressed }) => [styles.chip, { backgroundColor: theme.chatSoft }, pressed && styles.pressed]}>
          <Ionicons name="document-text-outline" size={14} color={theme.chatText} />
          <ThemedText type="small" style={[styles.chipText, { color: theme.chatText }]} numberOfLines={2}>
            {s.label}
          </ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

export function SourceSheet({ source, onClose }: { source: ChatSource | null; onClose: () => void }) {
  const theme = useTheme();
  return (
    <Modal visible={source !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom']}>
          <View style={styles.bar}>
            <ThemedText type="smallBold" style={styles.barTitle}>
              Источник ответа
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
              <ThemedText type="smallBold" style={{ color: theme.tint }}>
                Готово
              </ThemedText>
            </Pressable>
          </View>
          {source && (
            <ScrollView contentContainerStyle={styles.content}>
              <View style={[styles.head, { backgroundColor: theme.chatSoft }]}>
                <ThemedText type="smallBold" style={{ color: theme.chatText }}>
                  {source.label}
                </ThemedText>
                {source.title !== '' && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {source.title}
                  </ThemedText>
                )}
                <ThemedText type="small" themeColor="textSecondary">
                  {[source.edition, source.page ? `стр. ${source.page} PDF` : null].filter(Boolean).join(' · ')}
                </ThemedText>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                Текст извлечён из файла нормы автоматически: формулы и таблицы могли распознаться неточно — сверяйте с
                оригиналом (вкладка «Нормы»).
              </ThemedText>
              <ThemedText selectable>{source.text}</ThemedText>
            </ScrollView>
          )}
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chipsBlock: { gap: 6, marginTop: Spacing.two },
  caption: { fontSize: 11, lineHeight: 14, letterSpacing: 0.5 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    maxWidth: '100%',
  },
  chipText: { fontSize: 13, lineHeight: 17, flexShrink: 1, fontWeight: 700 },
  pressed: { opacity: 0.6 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.three },
  barTitle: { fontSize: 17 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  head: { padding: 14, borderRadius: Radius.md, gap: 2 },
});
