/**
 * Верх вкладки «Нормы» для студентов: подборки под задачу, «Как читать номер», словарь,
 * недавно открытые. Плюс метка уровня документа «Базовый / Специальный».
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CATALOG, type NormDocument } from '@/norms/catalog';
import { useRecentNorms } from '@/norms/recent-context';
import { COLLECTIONS, GLOSSARY, LEVEL_LABELS, levelOf } from '@/norms/study';

export function LevelBadge({ doc }: { doc: Pick<NormDocument, 'number'> }) {
  const theme = useTheme();
  const level = levelOf(doc);
  const basic = level === 'basic';
  return (
    <View style={[styles.badge, { backgroundColor: basic ? theme.success + '22' : theme.backgroundSelected }]}>
      <ThemedText type="small" style={[styles.badgeText, { color: basic ? theme.success : theme.textSecondary }]}>
        {LEVEL_LABELS[level]}
      </ThemedText>
    </View>
  );
}

export function NormsStudyHeader() {
  const theme = useTheme();
  const { recent } = useRecentNorms();
  const [guideOpen, setGuideOpen] = useState(false);
  const recentDocs = recent
    .map((id) => CATALOG.documents.find((d) => d.id === id))
    .filter((d): d is NormDocument => d !== undefined)
    .slice(0, 5);

  return (
    <View style={styles.block}>
      <ThemedText type="smallBold" style={styles.title}>
        Подборки под задачу
      </ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
        {COLLECTIONS.collections.map((c) => (
          <PressableScale
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={`${c.title}, документов: ${c.docs.length}`}
            onPress={() => router.push({ pathname: '/collection/[id]', params: { id: c.id } })}>
            <ThemedView type="backgroundElement" style={styles.card}>
              <Ionicons name={c.icon as keyof typeof Ionicons.glyphMap} size={26} color={theme.tint} />
              <ThemedText type="smallBold" style={styles.cardTitle} numberOfLines={3}>
                {c.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {c.docs.length} док.
              </ThemedText>
            </ThemedView>
          </PressableScale>
        ))}
      </ScrollView>

      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: guideOpen }}
          onPress={() => setGuideOpen((v) => !v)}
          style={[styles.pill, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="help-circle-outline" size={18} color={theme.tint} />
          <ThemedText type="small">Как читать номер</ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/glossary')}
          style={[styles.pill, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="book-outline" size={18} color={theme.tint} />
          <ThemedText type="small">Словарь · {GLOSSARY.terms.length}</ThemedText>
        </Pressable>
      </View>

      {guideOpen && <NumberGuide />}

      {recentDocs.length > 0 && (
        <View style={styles.recent}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.caption}>
            НЕДАВНО ОТКРЫТЫЕ
          </ThemedText>
          {recentDocs.map((d) => (
            <Pressable
              key={d.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/norm/[id]', params: { id: d.id } })}
              style={({ pressed }) => [styles.recentRow, pressed && styles.pressed]}>
              <Ionicons name="time-outline" size={16} color={theme.textSecondary} />
              <ThemedText type="small" numberOfLines={1} style={styles.flex}>
                <ThemedText type="smallBold">{d.number}</ThemedText> {d.title}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Разбор номера на примерах: каждая часть — что значит. */
export function NumberGuide() {
  const theme = useTheme();
  return (
    <ThemedView type="backgroundElement" style={styles.guide}>
      {GLOSSARY.numberGuide.map((g) => (
        <View key={g.example} style={styles.guideItem}>
          <ThemedText type="smallBold" style={styles.example}>
            {g.example}
          </ThemedText>
          {g.parts.map((p) => (
            <View key={p.part} style={styles.partRow}>
              <View style={[styles.partChip, { backgroundColor: theme.tint + '22' }]}>
                <ThemedText type="smallBold" style={{ color: theme.tint }}>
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
  block: { gap: Spacing.three },
  title: { fontSize: 20, lineHeight: 28 },
  cards: { gap: Spacing.two, paddingRight: Spacing.three },
  card: { width: 150, minHeight: 128, padding: Spacing.three, borderRadius: 14, gap: Spacing.one },
  cardTitle: { fontSize: 15, lineHeight: 20 },
  row: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
  },
  guide: { padding: Spacing.three, borderRadius: 12, gap: Spacing.four },
  guideItem: { gap: Spacing.two },
  example: { fontSize: 18, lineHeight: 24 },
  partRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  partChip: { paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 6, minWidth: 44, alignItems: 'center' },
  recent: { gap: Spacing.one },
  caption: { fontSize: 12, letterSpacing: 0.5 },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.one },
  pressed: { opacity: 0.6 },
  flex: { flex: 1 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999 },
  badgeText: { fontSize: 12, lineHeight: 16 },
});
