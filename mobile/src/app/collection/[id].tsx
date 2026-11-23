/**
 * Подборка под задачу: документы из каталога и одна строка «зачем» у каждого.
 * Список правит автор в data/norms/collections.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { GlossaryText } from '@/components/glossary-text';
import { FadeInItem, PressableScale } from '@/components/motion';
import { LevelBadge } from '@/components/norms-study';
import { BrokenFileBadge } from '@/components/status-badge';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CATALOG, isFileBroken } from '@/norms/catalog';
import { useFavorites } from '@/norms/favorites-context';
import { COLLECTIONS, findCollection, resolveCollection } from '@/norms/study';

export default function CollectionScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const collection = id ? findCollection(COLLECTIONS, id) : undefined;
  const { isFavorite } = useFavorites();

  if (!collection) {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Подборка не найдена.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  const { items } = resolveCollection(CATALOG, collection);

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: collection.title }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ThemedText type="small" themeColor="textSecondary">
          С чего начать по этой задаче. Подборка — подсказка, а не полный список: что требует ваш
          преподаватель, уточните у него.
        </ThemedText>

        {items.map(({ doc, why }, i) => (
          <FadeInItem key={doc.id} index={i}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`${doc.number}. ${why}`}
              onPress={() => router.push({ pathname: '/norm/[id]', params: { id: doc.id } })}>
              <ThemedView type="backgroundElement" style={styles.card}>
                <View style={styles.flex}>
                  <View style={styles.numberRow}>
                    {isFavorite(doc.id) && <Ionicons name="star" size={14} color={theme.accent} />}
                    <ThemedText type="smallBold" style={styles.flexShrink}>
                      {doc.number}
                    </ThemedText>
                  </View>
                  <GlossaryText text={why} type="small" />
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                    {doc.title}
                  </ThemedText>
                  <View style={styles.badges}>
                    <LevelBadge doc={doc} />
                    {isFileBroken(doc) && <BrokenFileBadge />}
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
              </ThemedView>
            </PressableScale>
          </FadeInItem>
        ))}

        {collection.draftingGuide && (
          <PressableScale accessibilityRole="button" onPress={() => router.push('/drafting')}>
            <ThemedView type="backgroundElement" style={styles.card}>
              <Ionicons name="document-text-outline" size={26} color={theme.tint} />
              <View style={styles.flex}>
                <ThemedText type="smallBold">Памятка «Оформление чертежей»</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Форматы, рамка, штамп, масштабы и чек-лист перед сдачей
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
            </ThemedView>
          </PressableScale>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: 12 },
  flex: { flex: 1, gap: 4 },
  flexShrink: { flexShrink: 1 },
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
});
