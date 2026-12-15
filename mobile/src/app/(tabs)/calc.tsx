/**
 * «Расчёты» (стиль iOS): крупный заголовок, поиск и один список — все калькуляторы видны сразу,
 * по группам («По нормам», «Сопромат», «Единицы», «Площади и объёмы», «Уклоны», «Инструменты»).
 * Функции других специальностей (стальная балка для не-РПЗС) — в свёрнутом блоке «Дополнительно» внизу;
 * поиск находит их сразу. Выбор группы ничего не скрывает, только меняет порядок (решение автора 2026-12-15).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { ExtraBlock } from '@/components/extra-block';
import { ListRow, ListSection } from '@/components/ios-list';
import { LargeTitleScreen } from '@/components/large-title-screen';
import { SearchField } from '@/components/search-field';
import { ThemedText } from '@/components/themed-text';
import { calcCountLabel, CALCULATORS, searchCalculators, topicTiles } from '@/calculators/registry';
import { searchTools, specialtyName, splitTools } from '@/calculators/specialty-tools';
import type { CalculatorDef, TopicId } from '@/calculators/types';
import { useProfile } from '@/profile/profile-context';

const TOPIC_ICONS: Record<TopicId, keyof typeof Ionicons.glyphMap> = {
  mechanics: 'git-commit-outline',
  units: 'swap-horizontal-outline',
  geometry: 'cube-outline',
  slopes: 'trending-up-outline',
};

function openCalc(calc: CalculatorDef) {
  router.push({ pathname: '/calc/[id]', params: { id: calc.id } });
}

export default function CalcCatalogScreen() {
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
  const foundCount = found.length + (toolMatches ? 1 : 0) + specialFound.length;

  const subtitle = `${calcCountLabel(CALCULATORS.length)}${withTools ? ' и инструменты' : ''}`;

  return (
    <LargeTitleScreen title="Расчёты" subtitle={subtitle} keyboardShouldPersistTaps="handled">
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Найти расчёт: балка, давление, бетон…"
        accessibilityLabel="Поиск по калькуляторам"
      />

      {searching ? (
        <ListSection
          header={`Найдено: ${foundCount}`}
          footer={foundCount === 0 ? 'Ничего не нашлось. Попробуйте другое слово: «балка», «давление», «бетон», «уклон».' : undefined}>
          {specialFound.map((t) => (
            <ListRow
              key={t.id}
              icon="construct-outline"
              title={t.title}
              subtitle={special.mine.includes(t) ? t.text : `${specialtyName(t)} · ${t.text}`}
              onPress={() => router.push(t.href)}
            />
          ))}
          {toolMatches && (
            <ListRow
              key="scan"
              icon="document-attach-outline"
              title="Фото в PDF"
              subtitle="Страницы с камеры или из галереи — в один PDF"
              onPress={() => router.push('/scan')}
            />
          )}
          {found.map((c) => (
            <ListRow key={c.id} icon={TOPIC_ICONS[c.topic]} title={c.title} subtitle={c.description} onPress={() => openCalc(c)} />
          ))}
        </ListSection>
      ) : (
        <>
          {special.mine.length > 0 && (
            <ListSection header="По нормам РК">
              {special.mine.map((t) => (
                <ListRow key={t.id} icon="construct-outline" title={t.title} subtitle={t.text} onPress={() => router.push(t.href)} />
              ))}
            </ListSection>
          )}

          {tiles.map((t) => (
            <ListSection key={t.topic.id} header={t.topic.name}>
              {t.calcs.map((c) => (
                <ListRow key={c.id} icon={TOPIC_ICONS[t.topic.id]} title={c.title} onPress={() => openCalc(c)} />
              ))}
            </ListSection>
          ))}

          {withTools && (
            <ListSection header="Инструменты">
              <ListRow
                key="scan"
                icon="document-attach-outline"
                title="Фото в PDF"
                subtitle="Страницы с камеры или из галереи — в один PDF"
                onPress={() => router.push('/scan')}
              />
            </ListSection>
          )}

          {extraCount > 0 && (
            <ExtraBlock
              open={extraOpen}
              onToggle={() => setExtraOpen((v) => !v)}
              subtitle={special.extra.map((g) => `${g.name} · ${g.tools.length}`).join(', ')}>
              {special.extra.map((g) => (
                <ListSection key={g.name} header={g.name}>
                  {g.tools.map((t) => (
                    <ListRow key={t.id} icon="construct-outline" title={t.title} subtitle={t.text} onPress={() => router.push(t.href)} />
                  ))}
                </ListSection>
              ))}
            </ExtraBlock>
          )}
        </>
      )}

      <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
        {special.mine.length > 0
          ? 'По нормам РК — «Стальная балка». Остальное — расчёты без норм: сопромат, геометрия, перевод единиц.'
          : extraCount > 0
            ? 'Здесь расчёты без норм: сопромат, геометрия, перевод единиц. Расчёты других специальностей (например, стальная балка по нормам РК) — в блоке «Дополнительно».'
            : 'Здесь расчёты без норм: сопромат, геометрия, перевод единиц.'}{' '}
        Все результаты — предварительные, не заменяют проверку инженером.
      </ThemedText>
    </LargeTitleScreen>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: 16, fontSize: 13, lineHeight: 18 },
});
