import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { LevelBadge, NormsStudyHeader } from '@/components/norms-study';
import { BrokenFileBadge, StatusBadge } from '@/components/status-badge';
import { EmptyState } from '@/components/illustrations';
import { FadeInItem, PressableScale } from '@/components/motion';
import { TabScreenScroll } from '@/components/tab-screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { SectionHeader } from '@/components/section-header';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  CATALOG,
  countByKind,
  filterAndGroup,
  hasOwnDocuments,
  isFileBroken,
  isGost,
  NORMS_KIND_LABELS,
  type DocGroup,
  type NormDocument,
  type NormsKind,
} from '@/norms/catalog';
import { onlyFavorites } from '@/norms/favorites';
import { useFavorites } from '@/norms/favorites-context';
import { haptic } from '@/hooks/haptics';
import { normCodesForGroup } from '@/profile/groups';
import { groupName } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';
import { formatDate } from '@/schedule/dates';

function countIn(groups: DocGroup[]): number {
  return groups.reduce((n, g) => n + g.documents.length, 0);
}

/** Если групп немного, они раскрыты сразу; если много — свёрнуты до нажатия. */
const OPEN_BY_DEFAULT_MAX_GROUPS = 3;

export default function NormsScreen() {
  const theme = useTheme();
  const { profile } = useProfile();
  const [kind, setKind] = useState<NormsKind>('norms');
  // Фильтр: моя группа + общие / все специальности / только избранные.
  const [filter, setFilter] = useState<'mine' | 'all' | 'fav'>('mine');
  const { favorites, isFavorite } = useFavorites();
  const [query, setQuery] = useState('');
  // Ручное раскрытие/сворачивание групп: ключ «вид:группа» → раскрыта ли.
  const [openState, setOpenState] = useState<Record<string, boolean>>({});

  if (profile === null) return null;

  const myGroupName = groupName(profile);
  const myCodes = normCodesForGroup(profile.groupId);
  const onlyMine = filter === 'mine';
  const codes = onlyMine ? myCodes : null;
  const allGroups = filterAndGroup(CATALOG, { kind, codes, query });
  const groups = filter === 'fav' ? onlyFavorites(allGroups, favorites) : allGroups;
  const counts =
    filter === 'fav'
      ? {
          norms: countIn(onlyFavorites(filterAndGroup(CATALOG, { kind: 'norms', codes, query }), favorites)),
          gost: countIn(onlyFavorites(filterAndGroup(CATALOG, { kind: 'gost', codes, query }), favorites)),
        }
      : countByKind(CATALOG, { codes, query });
  // Своих документов у группы пока нет (ТПГС, Кад, «Другое»…) — видны только общие (all).
  const noOwnNorms = !hasOwnDocuments(CATALOG, myCodes);
  const isSearching = query.trim() !== '';

  const kindOptions = (Object.keys(NORMS_KIND_LABELS) as NormsKind[]).map((value) => ({
    value,
    // Короткие подписи — чтобы обе кнопки помещались в одну строку.
    label: `${value === 'norms' ? 'СП и СН' : 'ГОСТы'} · ${counts[value]}`,
  }));
  const filterOptions = [
    { value: 'mine' as const, label: `${myGroupName} + общие` },
    { value: 'all' as const, label: 'Все' },
    { value: 'fav' as const, label: `★ Избранные${favorites.length ? ` · ${favorites.length}` : ''}` },
  ];

  const keyOf = (g: DocGroup) => `${kind}:${g.id}`;
  // Во время поиска всё раскрыто, чтобы найденное было видно сразу.
  const isOpen = (g: DocGroup) =>
    isSearching || (openState[keyOf(g)] ?? groups.length <= OPEN_BY_DEFAULT_MAX_GROUPS);
  const allOpen = groups.every(isOpen);

  function toggleGroup(g: DocGroup) {
    setOpenState((s) => ({ ...s, [keyOf(g)]: !isOpen(g) }));
  }

  function setAll(open: boolean) {
    setOpenState((s) => {
      const next = { ...s };
      for (const g of groups) next[keyOf(g)] = open;
      return next;
    });
  }

  const count = groups.reduce((n, g) => n + g.documents.length, 0);

  return (
    <ThemedView style={styles.container}>
      <TabScreenScroll
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
        header={
          // Синяя шапка: заголовок, маленькие кнопки «Как читать номер» и «Словарь», поиск.
          <SectionHeader section="norms">
            <View style={styles.titleRow}>
              <ThemedText type="title" style={styles.white}>
                Нормы
              </ThemedText>
              <View style={styles.headerButtons}>
                <HeaderPill icon="help-circle-outline" label="Номер" a11y="Как читать номер документа" onPress={() => router.push({ pathname: '/glossary', params: { show: 'number' } })} />
                <HeaderPill icon="book-outline" label="Словарь" a11y="Словарь терминов" onPress={() => router.push('/glossary')} />
              </View>
            </View>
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
                accessibilityLabel="Поиск по нормам"
              />
              {isSearching && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Очистить поиск"
                  hitSlop={10}
                  onPress={() => setQuery('')}>
                  <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
                </Pressable>
              )}
            </View>
          </SectionHeader>
        }>
        {/* Подборки под задачу. «Оформление чертежей» — тоже подборка. */}
        {!isSearching && <NormsStudyHeader />}

        <ChoiceChips options={kindOptions} value={kind} onChange={setKind} stretch />

        <ChoiceChips options={filterOptions} value={filter} onChange={(v) => { haptic.tick(); setFilter(v); }} />

        {onlyMine && noOwnNorms && (
          <ThemedView type="backgroundElement" style={styles.notice}>
            <Ionicons name="time-outline" size={20} color={theme.tint} />
            <ThemedText type="small" style={styles.flex}>
              Нормы для вашей группы скоро появятся. Пока показаны общие документы — для всех
              специальностей.
            </ThemedText>
          </ThemedView>
        )}

        <View style={styles.summaryRow}>
          <ThemedText type="small" themeColor="textSecondary">
            Найдено: {count}
          </ThemedText>
          {groups.length > 1 && !isSearching && (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setAll(!allOpen)}>
              <ThemedText type="small" style={{ color: theme.tint }}>
                {allOpen ? 'Свернуть все' : 'Развернуть все'}
              </ThemedText>
            </Pressable>
          )}
        </View>

        {groups.length === 0 && (
          <ThemedView type="backgroundElement" style={styles.empty}>
            <EmptyState
              art="search"
              title={filter === 'fav' && !isSearching ? 'В избранном пусто' : 'Ничего не найдено'}
              text={
                isSearching
                  ? `По запросу «${query.trim()}» в разделе «${NORMS_KIND_LABELS[kind]}» документов нет.`
                  : filter === 'fav'
                    ? 'Откройте документ и нажмите звёздочку ☆ в шапке — он появится здесь.'
                    : `В разделе «${NORMS_KIND_LABELS[kind]}» для ${myGroupName} документов нет.`
              }
            />
            {isSearching && <EmptyAction label="Очистить поиск" onPress={() => setQuery('')} />}
            {filter !== 'all' && <EmptyAction label="Показать все документы" onPress={() => setFilter('all')} />}
          </ThemedView>
        )}

        {groups.map((g) => {
          const open = isOpen(g);
          return (
            <View key={g.id} style={styles.group}>
              <PressableScale
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={`${g.name}, документов: ${g.documents.length}`}
                onPress={() => toggleGroup(g)}>
                <ThemedView type="backgroundSelected" style={styles.groupHeader}>
                  <Ionicons
                    name={open ? 'chevron-down' : 'chevron-forward'}
                    size={18}
                    color={theme.textSecondary}
                  />
                  <ThemedText type="smallBold" style={styles.groupTitle}>
                    {g.name}
                  </ThemedText>
                  <ThemedText type="smallBold" themeColor="textSecondary">
                    {g.documents.length}
                  </ThemedText>
                </ThemedView>
              </PressableScale>
              {open &&
                g.documents.map((d, i) => (
                  <FadeInItem key={d.id} index={i}>
                    <DocumentRow doc={d} favorite={isFavorite(d.id)} />
                  </FadeInItem>
                ))}
            </View>
          );
        })}

        <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
          Нормы — из официального каталога ЕГФНТД (new-shop.ksm.kz), ссылки проверены{' '}
          {formatDate(CATALOG.meta.compiled)}. «Размещён в ЕГФНТД» не значит «действует»: редакцию
          сверяйте по АГСК-1 на ksm.kz. ГОСТы — из прежнего списка, «статус уточняется» — их редакцию
          ещё нужно сверить. Список работает без интернета; интернет нужен только для кнопки «Открыть».
        </ThemedText>
      </TabScreenScroll>
    </ThemedView>
  );
}

/** Маленькая кнопка в синей шапке. */
function HeaderPill({
  icon,
  label,
  a11y,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  a11y: string;
  onPress: () => void;
}) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={styles.pill}>
      <Ionicons name={icon} size={16} color="#FFFFFF" />
      <ThemedText type="smallBold" style={styles.pillText}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

function EmptyAction({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.emptyAction, { backgroundColor: theme.primary }]}>
      <ThemedText type="smallBold" style={styles.emptyActionText}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

function DocumentRow({ doc, favorite }: { doc: NormDocument; favorite: boolean }) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${doc.number}${favorite ? ', в избранном' : ''}`}
      onPress={() => router.push({ pathname: '/norm/[id]', params: { id: doc.id } })}>
      <ThemedView type="backgroundElement" style={[styles.doc, { borderColor: theme.border }]}>
        <View style={styles.flex}>
          <View style={styles.numberRow}>
            {favorite && <Ionicons name="star" size={14} color={theme.accent} />}
            <ThemedText type="smallBold" style={styles.flexShrink}>
              {doc.number}
            </ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {doc.title}
          </ThemedText>
          <View style={styles.badges}>
            {doc.subgroup && doc.subgroup !== 'НТП' && doc.subgroup !== 'other' && (
              <ThemedText type="small" themeColor="textSecondary" style={styles.subgroup}>
                {doc.subgroup}
              </ThemedText>
            )}
            {!isGost(doc) && <LevelBadge doc={doc} />}
            <StatusBadge doc={doc} />
            {isFileBroken(doc) && <BrokenFileBadge />}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      </ThemedView>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.three, gap: Spacing.three },
  white: { color: '#FFFFFF' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  headerButtons: { flexDirection: 'row', gap: Spacing.two },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  pillText: { color: '#FFFFFF', fontSize: 13, lineHeight: 18 },
  flex: { flex: 1, gap: 4 },
  flexShrink: { flexShrink: 1 },
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.one },
  subgroup: { fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 12, fontFamily: FontFamily[500] },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  empty: { padding: Spacing.four, borderRadius: 12, gap: Spacing.three, alignItems: 'center' },
  center: { textAlign: 'center' },
  emptyAction: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.four, borderRadius: 999 },
  emptyActionText: { color: '#ffffff' },
  group: { gap: Spacing.two },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 14,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
  },
  groupTitle: { flex: 1 },
  doc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginLeft: Spacing.three,
  },
  footer: { marginTop: Spacing.two },
  pressed: { opacity: 0.6 },
});
