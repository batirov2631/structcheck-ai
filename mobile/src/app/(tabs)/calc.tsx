/**
 * «Расчёты» (стиль «Чертёж»): оранжевая шапка с поиском, ниже — сетка цветных плиток по группам
 * (Инструменты, Сопромат, Единицы, Площади и объёмы, Уклоны). Плитка с одним расчётом открывает его
 * сразу, с несколькими — список группы. Пока введён поиск — вместо плиток найденные расчёты.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ExtraBlock, ExtraHeading } from '@/components/extra-block';
import { FadeInItem, PressableScale } from '@/components/motion';
import { SectionHeader } from '@/components/section-header';
import { TabScreenScroll } from '@/components/tab-screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { calcCountLabel, CALCULATORS, searchCalculators, topicTiles } from '@/calculators/registry';
import { searchTools, specialtyName, splitTools } from '@/calculators/specialty-tools';
import type { CalculatorDef, TopicId } from '@/calculators/types';
import { FontFamily, Radius, Spacing, THEME_VARIANT } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/profile/profile-context';

/** Короткие подписи на плитках. */
const SHORT: Partial<Record<TopicId, string>> = { units: 'Единицы' };

const TOPIC_ICONS: Record<TopicId, keyof typeof Ionicons.glyphMap> = {
  mechanics: 'git-commit-outline',
  units: 'swap-horizontal-outline',
  geometry: 'cube-outline',
  slopes: 'trending-up-outline',
};

type TileStyle = 'navy' | 'orange' | 'soft' | 'navy2' | 'plain';
/** Цвета плиток по порядку (первая — «Инструменты», тёмно-синяя). */
const TILE_CYCLE: TileStyle[] = ['orange', 'soft', 'navy2', 'plain'];

function openCalc(calc: CalculatorDef) {
  router.push({ pathname: '/calc/[id]', params: { id: calc.id } });
}

export default function CalcCatalogScreen() {
  const theme = useTheme();
  const { profile } = useProfile();
  const [query, setQuery] = useState('');
  // «Дополнительно» свёрнут по умолчанию и не запоминается.
  const [extraOpen, setExtraOpen] = useState(false);
  if (profile === null) return null;

  const tiles = topicTiles(profile.groupId);
  const searching = query.trim() !== '';
  const found = searching ? searchCalculators(profile.groupId, query) : [];
  // «Фото в PDF» — только в приложении на телефоне: в веб-версии нет файлов на устройстве и Skia-фильтра.
  const withTools = Platform.OS !== 'web';
  const toolMatches = withTools && searching && /фото|pdf|пдф|скан/i.test(query);
  // Функции специальностей: свои — сверху, чужие — в «Дополнительно» (ничего не скрываем).
  const special = splitTools(profile.groupId);
  const specialFound = searchTools(profile.groupId, query);
  const extraCount = special.extra.reduce((n, g) => n + g.tools.length, 0);

  return (
    <ThemedView style={styles.container}>
      <TabScreenScroll
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
        header={
          <SectionHeader section="calc">
            <View>
              <ThemedText type="title" style={{ color: theme.onCalc }}>
                Расчёты
              </ThemedText>
              <ThemedText type="smallBold" style={[styles.subtitle, { color: theme.onCalc }]}>
                {calcCountLabel(CALCULATORS.length)}
                {withTools ? ' и инструменты' : ''}
              </ThemedText>
            </View>
            <View style={[styles.search, { backgroundColor: theme.backgroundElement }]}>
              <Ionicons name="search" size={18} color={theme.textSecondary} />
              <TextInput
                style={[styles.searchInput, { color: theme.text }]}
                value={query}
                onChangeText={setQuery}
                placeholder="Найти расчёт: балка, давление, бетон…"
                placeholderTextColor={theme.textSecondary}
                returnKeyType="search"
                autoCorrect={false}
                accessibilityLabel="Поиск по калькуляторам"
              />
              {searching && (
                <Pressable accessibilityRole="button" accessibilityLabel="Очистить поиск" hitSlop={10} onPress={() => setQuery('')}>
                  <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
                </Pressable>
              )}
            </View>
          </SectionHeader>
        }>
        {searching ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Найдено: {found.length + (toolMatches ? 1 : 0) + specialFound.length}
            </ThemedText>
            {specialFound.map((t) => (
              <ListRow
                key={t.id}
                icon="construct-outline"
                title={special.mine.includes(t) ? t.title : `${t.title} · ${specialtyName(t)}`}
                text={t.text}
                onPress={() => router.push(t.href)}
              />
            ))}
            {toolMatches && (
              <ListRow
                icon="document-attach-outline"
                title="Фото в PDF"
                text="Инструмент: страницы с камеры или из галереи — в один PDF"
                onPress={() => router.push('/scan')}
              />
            )}
            {found.map((c, i) => (
              <FadeInItem key={c.id} index={i}>
                <ListRow icon={TOPIC_ICONS[c.topic]} title={c.title} text={c.description} onPress={() => openCalc(c)} />
              </FadeInItem>
            ))}
            {found.length === 0 && !toolMatches && specialFound.length === 0 && (
              <ThemedText type="small" themeColor="textSecondary">
                Ничего не нашлось. Попробуйте другое слово: «балка», «давление», «бетон», «уклон».
              </ThemedText>
            )}
          </>
        ) : (
          <>
          <View style={styles.grid}>
            {special.mine.map((t) => (
              <FadeInItem key={t.id} style={styles.wide}>
                <Tile
                  kind="navy2"
                  icon="construct-outline"
                  title={t.title}
                  text={t.text}
                  count={t.badge}
                  onPress={() => router.push(t.href)}
                />
              </FadeInItem>
            ))}
            {withTools && (
              <FadeInItem style={styles.cell}>
                <Tile
                  kind="navy"
                  icon="document-attach-outline"
                  title="Инструменты"
                  text="Фото в PDF"
                  count="1 инструмент"
                  onPress={() => router.push('/scan')}
                />
              </FadeInItem>
            )}
            {tiles.map((t, i) => (
              <FadeInItem key={t.topic.id} index={i + 1} style={styles.cell}>
                <Tile
                  kind={TILE_CYCLE[i % TILE_CYCLE.length]}
                  icon={TOPIC_ICONS[t.topic.id]}
                  title={SHORT[t.topic.id] ?? t.topic.name}
                  text={t.calcs.map((c) => c.title).join(', ')}
                  count={calcCountLabel(t.calcs.length)}
                  onPress={() =>
                    t.calcs.length === 1
                      ? openCalc(t.calcs[0])
                      : router.push({ pathname: '/calc-group/[topic]', params: { topic: t.topic.id } })
                  }
                />
              </FadeInItem>
            ))}
          </View>
          {extraCount > 0 && (
            <ExtraBlock
              open={extraOpen}
              onToggle={() => setExtraOpen((v) => !v)}
              subtitle={special.extra.map((g) => `${g.name} · ${g.tools.length}`).join(', ')}>
              {special.extra.map((g) => (
                <View key={g.name} style={styles.extraGroup}>
                  <ExtraHeading>{g.name}</ExtraHeading>
                  {g.tools.map((t, i) => (
                    <FadeInItem key={t.id} index={i}>
                      <ListRow icon="construct-outline" title={t.title} text={t.text} onPress={() => router.push(t.href)} />
                    </FadeInItem>
                  ))}
                </View>
              ))}
            </ExtraBlock>
          )}
          </>
        )}

        <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
          {special.mine.length > 0
            ? 'Плитки ниже — расчёты без норм: сопромат, геометрия, перевод единиц. По нормам РК — «Стальная балка».'
            : extraCount > 0
              ? 'Здесь расчёты без норм: сопромат, геометрия, перевод единиц. Расчёты других специальностей (например, стальная балка по нормам РК) — в блоке «Дополнительно».'
              : 'Здесь расчёты без норм: сопромат, геометрия, перевод единиц.'}{' '}
          Все результаты — предварительные, не заменяют проверку инженером.
        </ThemedText>
      </TabScreenScroll>
    </ThemedView>
  );
}

function Tile({
  kind,
  icon,
  title,
  text,
  count,
  onPress,
}: {
  kind: TileStyle;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  count: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  // ВРЕМЕННО (выбор дизайна): в варианте B цветные плитки становятся светлыми карточками.
  const shown: TileStyle = THEME_VARIANT === 'B' && (kind === 'orange' || kind === 'soft') ? 'plain' : kind;
  const look = {
    navy: { bg: theme.navy, fg: '#FFFFFF', accent: theme.onNavyAccent, border: 'transparent' },
    navy2: { bg: theme.navy2, fg: '#FFFFFF', accent: theme.onNavyAccent, border: 'transparent' },
    orange: { bg: theme.calc, fg: theme.onCalc, accent: theme.onCalc, border: 'transparent' },
    soft: { bg: theme.calcSoft, fg: theme.text, accent: theme.accentText, border: 'transparent' },
    plain: { bg: theme.backgroundElement, fg: theme.text, accent: theme.accentText, border: theme.border },
  }[shown];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${count}`}
      onPress={onPress}
      style={[styles.tile, THEME_VARIANT !== 'current' && styles.tileShadow, { backgroundColor: look.bg, borderColor: look.border }]}>
      <Ionicons name={icon} size={28} color={look.accent} />
      <ThemedText style={[styles.tileTitle, { color: look.fg }]}>{title}</ThemedText>
      <ThemedText type="small" style={[styles.tileText, { color: look.fg }]} numberOfLines={3}>
        {text}
      </ThemedText>
      <ThemedText type="smallBold" style={[styles.tileCount, { color: look.accent }]}>
        {count}
      </ThemedText>
    </PressableScale>
  );
}

function ListRow({
  icon,
  title,
  text,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale accessibilityRole="button" onPress={onPress}>
      <ThemedView type="backgroundElement" style={[styles.row, { borderColor: theme.border }]}>
        <View style={[styles.rowIcon, { backgroundColor: theme.calcSoft }]}>
          <Ionicons name={icon} size={20} color={theme.accentText} />
        </View>
        <View style={styles.flex}>
          <ThemedText type="smallBold" style={styles.rowTitle}>
            {title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {text}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      </ThemedView>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.three, gap: Spacing.three },
  subtitle: { opacity: 0.85 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 12, fontFamily: FontFamily[500] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '47%', flexGrow: 1 },
  wide: { width: '100%' },
  tile: { minHeight: 156, padding: Spacing.three, borderRadius: Radius.xl, gap: Spacing.two, borderWidth: 1 },
  tileShadow: { boxShadow: '0 6px 18px rgba(26, 20, 70, 0.08)' },
  tileTitle: { fontSize: 17, lineHeight: 22, fontWeight: 800 },
  tileText: { fontSize: 13, lineHeight: 18, opacity: 0.9 },
  tileCount: { marginTop: 'auto', fontSize: 12, lineHeight: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: 14, borderRadius: Radius.md, borderWidth: 1 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15 },
  flex: { flex: 1, gap: 2 },
  footer: { marginTop: Spacing.two },
  extraGroup: { gap: Spacing.two },
});
