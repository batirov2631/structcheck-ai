/**
 * Словарь терминов норм простыми словами + «Как читать номер документа».
 * Тексты — data/norms/glossary.json (согласованы с автором).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { FadeInItem } from '@/components/motion';
import { NumberGuide } from '@/components/norms-study';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { normalizeForSearch } from '@/norms/catalog';
import { GLOSSARY } from '@/norms/study';

export default function GlossaryScreen() {
  const theme = useTheme();
  // Кнопка «Номер» в шапке «Норм» открывает только разбор номера документа.
  const onlyNumber = useLocalSearchParams<{ show?: string }>().show === 'number';
  const [query, setQuery] = useState('');

  if (onlyNumber) {
    return (
      <ThemedView style={styles.container}>
        <Stack.Screen options={{ title: 'Как читать номер' }} />
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText type="small" themeColor="textSecondary">
            Из номера документа видно, что это за документ, к какой теме он относится и какого он года.
          </ThemedText>
          <NumberGuide />
        </ScrollView>
      </ThemedView>
    );
  }
  const q = normalizeForSearch(query);
  const terms = GLOSSARY.terms.filter((t) => !q || normalizeForSearch(`${t.term} ${t.definition}`).includes(q));

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}>
        <View style={[styles.search, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="search" size={18} color={theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Найти термин"
            placeholderTextColor={theme.textSecondary}
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>

        {terms.map((t, i) => (
          <FadeInItem key={t.id} index={i}>
            <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
              <ThemedText type="smallBold" style={styles.term}>
                {t.term}
              </ThemedText>
              <ThemedText type="small">{t.definition}</ThemedText>
            </ThemedView>
          </FadeInItem>
        ))}
        {terms.length === 0 && (
          <ThemedText type="small" themeColor="textSecondary">
            Такого термина в словаре нет.
          </ThemedText>
        )}

        {!q && (
          <>
            <ThemedText type="smallBold" style={styles.heading}>
              Как читать номер документа
            </ThemedText>
            <NumberGuide />
          </>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six },
  search: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: 14, borderRadius: Radius.md },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 12, fontFamily: FontFamily[500] },
  card: { padding: 14, borderRadius: Radius.md, gap: Spacing.one, borderWidth: 1 },
  term: { fontSize: 16 },
  heading: { fontSize: 20, lineHeight: 28, marginTop: Spacing.three },
});
