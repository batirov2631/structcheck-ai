import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { LevelBadge, NormsStudyHeader } from '@/components/norms-study';
import { BrokenFileBadge, StatusBadge } from '@/components/status-badge';
import { EmptyState } from '@/components/illustrations';
import { ExtraBlock, ExtraHeading } from '@/components/extra-block';
import { PressableScale } from '@/components/motion';
import { IconTile, ListRow, ListSection } from '@/components/ios-list';
import { LargeTitleScreen } from '@/components/large-title-screen';
import { SearchField } from '@/components/search-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, TileColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  CATALOG,
  countByKind,
  filterAndGroup,
  hasOwnDocuments,
  isFileBroken,
  isGost,
  NORMS_KIND_LABELS,
  splitBySpecialty,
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
/** В «Дополнительно» специальность раскрыта сразу, только если документов не больше этого. */
const EXTRA_OPEN_MAX_DOCS = 10;

export default function NormsScreen() {
  const theme = useTheme();
  const { profile } = useProfile();
  const [kind, setKind] = useState<NormsKind>('norms');
  // «Все» — свои и общие сверху, остальные специальности в «Дополнительно»; «Избранное» — только отмеченные.
  // Выбор группы ничего не скрывает, только меняет порядок (решение автора 2026-12-15).
  const [filter, setFilter] = useState<'all' | 'fav'>('all');
  const { favorites, isFavorite } = useFavorites();
  const [query, setQuery] = useState('');
  // Ручное раскрытие/сворачивание групп: ключ «вид:группа» → раскрыта ли.
  const [openState, setOpenState] = useState<Record<string, boolean>>({});
  // «Дополнительно» свёрнут по умолчанию и не запоминается.
  const [extraOpen, setExtraOpen] = useState(false);

  if (profile === null) return null;

  const myGroupName = groupName(profile);
  const myCodes = normCodesForGroup(profile.groupId);
  const isFav = filter === 'fav';
  const split = isFav ? null : splitBySpecialty(CATALOG, { kind, myCodes, query });
  const groups = split ? split.mine : onlyFavorites(filterAndGroup(CATALOG, { kind, codes: null, query }), favorites);
  const extra = split ? split.extra : [];
  const counts = isFav
    ? {
        norms: countIn(onlyFavorites(filterAndGroup(CATALOG, { kind: 'norms', codes: null, query }), favorites)),
        gost: countIn(onlyFavorites(filterAndGroup(CATALOG, { kind: 'gost', codes: null, query }), favorites)),
      }
    : countByKind(CATALOG, { codes: null, query });
  // Своих документов у группы пока нет (ТПГС, Кад, «Другое»…) — сверху только общие (all).
  const noOwnNorms = !hasOwnDocuments(CATALOG, myCodes);
  const isSearching = query.trim() !== '';
  const extraCount = extra.reduce((n, b) => n + b.count, 0);
  // Во время поиска «Дополнительно» раскрыт, чтобы найденное было видно сразу.
  const showExtra = extraOpen || isSearching;

  const kindOptions = (Object.keys(NORMS_KIND_LABELS) as NormsKind[]).map((value) => ({
    value,
    // Короткие подписи — чтобы обе кнопки помещались в одну строку.
    label: `${value === 'norms' ? 'СП и СН' : 'ГОСТы'} · ${counts[value]}`,
  }));
  const filterOptions = [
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

  // Документ с двумя специальностями (архитектура и дизайн) лежит в «Дополнительно» дважды — считаем один раз.
  const count = new Set([...groups, ...extra.flatMap((b) => b.groups)].flatMap((g) => g.documents.map((d) => d.id))).size;

  return (
    <LargeTitleScreen tab="norms" title="Нормы" subtitle={`${myGroupName} · найдено ${count}`} keyboardShouldPersistTaps="handled">
      <SearchField value={query} onChangeText={setQuery} placeholder="Поиск по номеру или названию" accessibilityLabel="Поиск по нормам" />

      <ChoiceChips options={kindOptions} value={kind} onChange={setKind} stretch />
      <ChoiceChips options={filterOptions} value={filter} onChange={(v) => { haptic.tick(); setFilter(v); }} stretch />

      {/* Подборки под задачу и справка — строками списка (не больше 2 нажатий от вкладки). */}
      {!isSearching && <NormsStudyHeader />}
      {!isSearching && (
        <ListSection header="Справка" description="Как устроены номера СП РК и ГОСТ, что значат термины">
          <ListRow
            key="number"
            icon="help-circle"
            color={TileColors.indigo}
            title="Как читать номер документа"
            onPress={() => router.push({ pathname: '/glossary', params: { show: 'number' } })}
          />
          <ListRow key="glossary" icon="library" color={TileColors.orange} title="Словарь терминов" onPress={() => router.push('/glossary')} />
        </ListSection>
      )}

      {!isFav && noOwnNorms && !isSearching && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
          Нормы для {myGroupName} скоро появятся. Сверху — общие документы для всех специальностей,
          нормы других специальностей — в блоке «Дополнительно» ниже.
        </ThemedText>
      )}

      {count === 0 && (
        <View style={[styles.empty, { backgroundColor: theme.backgroundElement }]}>
          <EmptyState
            art="search"
            title={isFav && !isSearching ? 'В избранном пусто' : 'Ничего не найдено'}
            text={
              isSearching
                ? `По запросу «${query.trim()}» в разделе «${NORMS_KIND_LABELS[kind]}» документов нет.`
                : isFav
                  ? 'Откройте документ и нажмите звёздочку ☆ в шапке — он появится здесь.'
                  : `В разделе «${NORMS_KIND_LABELS[kind]}» документов нет.`
            }
          />
          {isSearching && <EmptyAction label="Очистить поиск" onPress={() => setQuery('')} />}
          {isFav && <EmptyAction label="Показать все документы" onPress={() => setFilter('all')} />}
        </View>
      )}

      {groups.length > 0 && (
        <View style={styles.groups}>
          <View style={styles.summaryRow}>
            <View style={styles.flex}>
              <ThemedText style={[styles.summary, { color: theme.textSecondary }]}>
                {isFav ? 'Избранное' : 'Документы'}
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.summaryNote}>
                {isFav
                  ? 'Документы, отмеченные звёздочкой'
                  : noOwnNorms
                    ? 'Общие для всех специальностей; нажмите на раздел, чтобы свернуть'
                    : `Для ${myGroupName} и общие; нажмите на раздел, чтобы свернуть`}
              </ThemedText>
            </View>
            {groups.length > 1 && !isSearching && (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setAll(!allOpen)}>
                <ThemedText style={[styles.summaryAction, { color: theme.tint }]}>
                  {allOpen ? 'Свернуть все' : 'Развернуть все'}
                </ThemedText>
              </Pressable>
            )}
          </View>
          {groups.map((g) => (
            <DocGroupView key={g.id} group={g} open={isOpen(g)} onToggle={() => toggleGroup(g)} isFavorite={isFavorite} />
          ))}
        </View>
      )}

      {extraCount > 0 && (
        <ExtraBlock
          open={showExtra}
          onToggle={() => setExtraOpen(!showExtra)}
          subtitle={extra.map((b) => `${b.name} · ${b.count}`).join(', ')}>
          {extra.map((b) => (
            <View key={b.code} style={styles.groups}>
              <ExtraHeading>
                {b.name} · {b.count}
              </ExtraHeading>
              {b.groups.map((g) => {
                const key = `${kind}:${b.code}:${g.id}`;
                // Внутри «Дополнительно» разделы свёрнуты; сразу раскрыты только совсем маленькие специальности.
                const open = isSearching || (openState[key] ?? b.count <= EXTRA_OPEN_MAX_DOCS);
                return (
                  <DocGroupView
                    key={g.id}
                    group={g}
                    open={open}
                    onToggle={() => setOpenState((s) => ({ ...s, [key]: !open }))}
                    isFavorite={isFavorite}
                  />
                );
              })}
            </View>
          ))}
        </ExtraBlock>
      )}

      <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
        Нормы — из официального каталога ЕГФНТД (new-shop.ksm.kz), ссылки проверены{' '}
        {formatDate(CATALOG.meta.compiled)}. «Размещён в ЕГФНТД» не значит «действует»: редакцию
        сверяйте по АГСК-1 на ksm.kz. ГОСТы — из прежнего списка, «статус уточняется» — их редакцию
        ещё нужно сверить. Список работает без интернета; интернет нужен только для кнопки «Открыть».
      </ThemedText>
    </LargeTitleScreen>
  );
}

/** Раздел каталога: заголовок со счётчиком (нажатие сворачивает) и документы. */
function DocGroupView({
  group: g,
  open,
  onToggle,
  isFavorite,
}: {
  group: DocGroup;
  open: boolean;
  onToggle: () => void;
  isFavorite: (id: string) => boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${g.name}, документов: ${g.documents.length}`}
        onPress={onToggle}
        style={({ pressed }) => [styles.groupHeader, pressed && { backgroundColor: theme.backgroundSelected }]}>
        <IconTile icon="folder" color={TileColors.green} />
        <ThemedText style={styles.groupTitle}>{g.name}</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.groupCount}>
          {g.documents.length}
        </ThemedText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textSecondary} />
      </Pressable>
      {open &&
        g.documents.map((d) => (
          <View key={d.id}>
            <View style={[styles.separator, { backgroundColor: theme.separator, marginLeft: open ? 57 : 16 }]} />
            <DocumentRow doc={d} favorite={isFavorite(d.id)} />
          </View>
        ))}
    </View>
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${doc.number}${favorite ? ', в избранном' : ''}`}
      onPress={() => router.push({ pathname: '/norm/[id]', params: { id: doc.id } })}
      style={({ pressed }) => [styles.doc, pressed && { backgroundColor: theme.backgroundSelected }]}>
      <IconTile icon={isGost(doc) ? 'ribbon' : 'document-text'} color={isGost(doc) ? TileColors.indigo : TileColors.teal} />
      <View style={styles.flex}>
        <View style={styles.numberRow}>
          {favorite && <Ionicons name="star" size={14} color={theme.accent} />}
          <ThemedText style={[styles.docNumber, styles.flexShrink]}>{doc.number}</ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.docTitle}>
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
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} style={styles.docChevron} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 3 },
  flexShrink: { flexShrink: 1 },
  note: { paddingHorizontal: 16, fontSize: 13, lineHeight: 18 },
  groups: { gap: Spacing.three },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  summary: { fontSize: 13, lineHeight: 18, textTransform: 'uppercase', letterSpacing: 0.2 },
  summaryNote: { fontSize: 13, lineHeight: 18 },
  summaryAction: { fontSize: 15, lineHeight: 20 },
  empty: { padding: Spacing.four, borderRadius: Radius.md, gap: Spacing.three, alignItems: 'center' },
  emptyAction: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.four, borderRadius: 999 },
  emptyActionText: { color: '#ffffff' },
  card: { borderRadius: Radius.md, overflow: 'hidden' },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 44 },
  groupTitle: { flex: 1, fontSize: 17, lineHeight: 22, fontWeight: '600' },
  groupCount: { fontSize: 17, lineHeight: 22 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  doc: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  docChevron: { alignSelf: 'center' },
  docNumber: { fontSize: 17, lineHeight: 22, fontWeight: '500' },
  docTitle: { fontSize: 13, lineHeight: 18 },
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.one, marginTop: 2 },
  subgroup: { fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
});
