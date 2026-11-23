/**
 * Вкладка «Нормы» для студентов: лента «Подборки под задачу», разбор номера документа
 * и метка уровня «Базовый / Специальный». «Как читать номер» и «Словарь» — кнопки в синей шапке.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { NormDocument } from '@/norms/catalog';
import { COLLECTIONS, GLOSSARY, LEVEL_LABELS, levelOf } from '@/norms/study';

export function LevelBadge({ doc }: { doc: Pick<NormDocument, 'number'> }) {
  const theme = useTheme();
  const level = levelOf(doc);
  const basic = level === 'basic';
  return (
    <View style={[styles.badge, { backgroundColor: basic ? theme.todaySoft : theme.backgroundSelected }]}>
      <ThemedText type="small" style={[styles.badgeText, { color: basic ? theme.todayText : theme.textSecondary }]}>
        {LEVEL_LABELS[level]}
      </ThemedText>
    </View>
  );
}

/** Лента подборок под задачу (данные — data/norms/collections.json). */
export function NormsStudyHeader() {
  const theme = useTheme();
  return (
    <View style={styles.block}>
      <ThemedText style={Type.section}>Подборки под задачу</ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
        {COLLECTIONS.collections.map((c) => (
          <PressableScale
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={`${c.title}, документов: ${c.docs.length}`}
            onPress={() => router.push({ pathname: '/collection/[id]', params: { id: c.id } })}>
            <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
              <View style={[styles.icon, { backgroundColor: theme.normsSoft }]}>
                <Ionicons name={c.icon as keyof typeof Ionicons.glyphMap} size={22} color={theme.normsText} />
              </View>
              <ThemedText type="smallBold" style={styles.cardTitle} numberOfLines={3}>
                {c.title}
              </ThemedText>
              <ThemedText type="smallBold" style={[styles.count, { color: theme.normsText }]}>
                {c.docs.length} док.
              </ThemedText>
            </ThemedView>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

/** Разбор номера на примерах: каждая часть — что значит. */
export function NumberGuide() {
  const theme = useTheme();
  return (
    <ThemedView type="backgroundElement" style={[styles.guide, { borderColor: theme.border }]}>
      {GLOSSARY.numberGuide.map((g) => (
        <View key={g.example} style={styles.guideItem}>
          <ThemedText type="smallBold" style={styles.example}>
            {g.example}
          </ThemedText>
          {g.parts.map((p) => (
            <View key={p.part} style={styles.partRow}>
              <View style={[styles.partChip, { backgroundColor: theme.normsSoft }]}>
                <ThemedText type="smallBold" style={{ color: theme.normsText }}>
                  {p.part}
                </ThemedText>
              </View>
              <ThemedText type="small" style={styles.flex}>
                {p.meaning}
              </ThemedText>
            </View>
          ))}
          <ThemedText type="small" themeColor="textSecondary">
            {g.note}
          </ThemedText>
        </View>
      ))}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  cards: { gap: 10, paddingRight: Spacing.three },
  card: { width: 150, minHeight: 140, padding: 14, borderRadius: Radius.xl, gap: Spacing.two, borderWidth: 1 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, lineHeight: 20 },
  count: { marginTop: 'auto', fontSize: 12, lineHeight: 16 },
  guide: { padding: Spacing.three, borderRadius: Radius.md, gap: Spacing.four, borderWidth: 1 },
  guideItem: { gap: Spacing.two },
  example: { fontSize: 18, lineHeight: 24 },
  partRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  partChip: { paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 6, minWidth: 44, alignItems: 'center' },
  flex: { flex: 1 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999 },
  badgeText: { fontSize: 12, lineHeight: 16 },
});
