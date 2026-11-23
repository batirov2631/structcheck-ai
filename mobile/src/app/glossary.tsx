/**
 * Словарь терминов норм простыми словами + «Как читать номер документа».
 * Тексты — data/norms/glossary.json (согласованы с автором).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { FadeInItem } from '@/components/motion';
import { NumberGuide } from '@/components/norms-study';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { normalizeForSearch } from '@/norms/catalog';
import { GLOSSARY } from '@/norms/study';

export default function GlossaryScreen() {
  const theme = useTheme();
  const [query, setQuery] = useState('');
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
            <ThemedView type="backgroundElement" style={styles.card}>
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
  search: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: 10 },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: Spacing.three },
  card: { padding: Spacing.three, borderRadius: 12, gap: Spacing.one },
  term: { fontSize: 16 },
  heading: { fontSize: 20, lineHeight: 28, marginTop: Spacing.three },
});
