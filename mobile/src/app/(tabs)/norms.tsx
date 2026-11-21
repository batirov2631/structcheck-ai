import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { StatusBadge } from '@/components/status-badge';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  CATALOG,
  filterAndGroup,
  NORMS_KIND_LABELS,
  type NormDocument,
  type NormsKind,
} from '@/norms/catalog';
import { useProfile } from '@/profile/profile-context';
import { getSpecialty } from '@/profile/specialties';

const KIND_OPTIONS = (Object.keys(NORMS_KIND_LABELS) as NormsKind[]).map((value) => ({
  value,
  label: NORMS_KIND_LABELS[value],
}));

export default function NormsScreen() {
  const theme = useTheme();
  const { profile } = useProfile();
  const [kind, setKind] = useState<NormsKind>('norms');
  const [onlyMine, setOnlyMine] = useState(true);
  const [query, setQuery] = useState('');

  if (profile === null) return null;

  const mySpecialty = getSpecialty(profile.specialtyId);
  const groups = filterAndGroup(CATALOG, {
    kind,
    specialty: onlyMine ? profile.specialtyId : null,
    query,
  });
  const count = groups.reduce((n, g) => n + g.documents.length, 0);

  const filterOptions = [
    { value: 'mine' as const, label: `${mySpecialty.shortName} + общие` },
    { value: 'all' as const, label: 'Все специальности' },
  ];

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}>
        {profile.role === 'student' && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/drafting')}
            style={({ pressed }) => pressed && styles.pressed}>
            <ThemedView type="backgroundElement" style={styles.draftingCard}>
              <Ionicons name="document-text-outline" size={28} color={theme.tint} />
              <View style={styles.flex}>
                <ThemedText type="smallBold" style={styles.draftingTitle}>
                  Оформление чертежей
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Форматы, рамка, штамп, масштабы и чек-лист перед сдачей
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
            </ThemedView>
          </Pressable>
        )}

        <ChoiceChips options={KIND_OPTIONS} value={kind} onChange={setKind} stretch />

        <View style={[styles.search, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="search" size={18} color={theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск по номеру или названию"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
        </View>

        <ChoiceChips
          options={filterOptions}
          value={onlyMine ? 'mine' : 'all'}
          onChange={(v) => setOnlyMine(v === 'mine')}
        />

        {onlyMine && profile.specialtyId === 'tpgs' && CATALOG.meta.note && (
          <ThemedText type="small" themeColor="textSecondary">
            Для ТПГС пока показаны только общие документы: список специальности будет дополнен.
          </ThemedText>
        )}

        <ThemedText type="small" themeColor="textSecondary">
          Найдено документов: {count}
        </ThemedText>

        {groups.length === 0 && (
          <ThemedView type="backgroundElement" style={styles.empty}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              Ничего не найдено. Попробуйте другой запрос или «Все специальности».
            </ThemedText>
          </ThemedView>
        )}

        {groups.map((g) => (
          <View key={g.section.id} style={styles.group}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
              {g.section.name}
            </ThemedText>
            {g.documents.map((d) => (
              <DocumentRow key={d.id} doc={d} />
            ))}
          </View>
        ))}

        <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
          «Статус уточняется» — номер найден в источнике, но актуальность редакции ещё нужно сверить
          в официальном каталоге (ksm.kz). Список работает без интернета; интернет нужен только для
          кнопки «Открыть источник».
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

function DocumentRow({ doc }: { doc: NormDocument }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/norm/[id]', params: { id: doc.id } })}
      style={({ pressed }) => pressed && styles.pressed}>
      <ThemedView type="backgroundElement" style={styles.doc}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">{doc.number}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {doc.title}
          </ThemedText>
          <StatusBadge doc={doc} />
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  flex: { flex: 1, gap: 4 },
  draftingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 14,
  },
  draftingTitle: { fontSize: 16 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: Spacing.three },
  empty: { padding: Spacing.four, borderRadius: 12 },
  center: { textAlign: 'center' },
  group: { gap: Spacing.two },
  sectionTitle: { textTransform: 'uppercase', fontSize: 12, letterSpacing: 0.5 },
  doc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
  },
  footer: { marginTop: Spacing.two },
  pressed: { opacity: 0.6 },
});
