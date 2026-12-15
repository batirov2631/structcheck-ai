/**
 * Вкладка «Нормы» для студентов: лента «Подборки под задачу», разбор номера документа
 * и метка уровня «Базовый / Специальный». «Как читать номер» и «Словарь» — строки списка «Справка».
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ListRow, ListSection } from '@/components/ios-list';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing, TileColors } from '@/constants/theme';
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

/** Цвета квадратиков подборок — по очереди, чтобы строки различались. */
const COLLECTION_COLORS = [TileColors.blue, TileColors.orange, TileColors.brown, TileColors.green, TileColors.red, TileColors.indigo];

/** Подборки под задачу (данные — data/norms/collections.json) — строками списка. */
export function NormsStudyHeader() {
  return (
    <ListSection header="Подборки под задачу" description="Нужные документы для курсового и типовых задач">
      {COLLECTIONS.collections.map((c, i) => (
        <ListRow
          key={c.id}
          icon={c.icon as keyof typeof Ionicons.glyphMap}
          color={COLLECTION_COLORS[i % COLLECTION_COLORS.length]}
          title={c.title}
          value={`${c.docs.length}`}
          accessibilityLabel={`${c.title}, документов: ${c.docs.length}`}
          onPress={() => router.push({ pathname: '/collection/[id]', params: { id: c.id } })}
        />
      ))}
    </ListSection>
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
  icon: { width: 38, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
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
