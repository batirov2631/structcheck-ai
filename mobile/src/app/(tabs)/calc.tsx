/**
 * «Расчёты» (стиль iOS, цвет вкладки — оранжевый): крупный заголовок, сверху 2–3 крупные цветные
 * карточки (Стальная балка, Фото в PDF, Перевод единиц), поиск и один список с цветными значками —
 * все калькуляторы видны сразу,
 * по группам («По нормам», «Сопромат», «Единицы», «Площади и объёмы», «Уклоны», «Инструменты»).
 * Функции других специальностей (стальная балка для не-РПЗС) — в свёрнутом блоке «Дополнительно» внизу;
 * поиск находит их сразу. Выбор группы ничего не скрывает, только меняет порядок (решение автора 2026-12-15).
 */

import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { ExtraBlock } from '@/components/extra-block';
import { HeroCard, HeroRow } from '@/components/hero-card';
import { ListRow, ListSection } from '@/components/ios-list';
import { LargeTitleScreen } from '@/components/large-title-screen';
import { SearchField } from '@/components/search-field';
import { ThemedText } from '@/components/themed-text';
import { calcCountLabel, CALCULATORS, searchCalculators, topicTiles } from '@/calculators/registry';
import { searchTools, specialtyName, splitTools } from '@/calculators/specialty-tools';
import { NORMS_CALC_STYLE, TOOLS_STYLE, TOPIC_STYLE } from '@/calculators/topic-style';
import type { CalculatorDef } from '@/calculators/types';
import { HeroColors, TileColors } from '@/constants/theme';
import { useProfile } from '@/profile/profile-context';

function openCalc(calc: CalculatorDef) {
  router.push({ pathname: '/calc/[id]', params: { id: calc.id } });
}

function openTopic(topic: string) {
  router.push({ pathname: '/calc-group/[topic]', params: { topic } });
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
  // Калькулятор есть везде, и в вебе.
  const calcMatches = searching && /кальк|посчит|счита|calc/i.test(query);
  // Функции специальностей: свои — сверху, чужие — в «Дополнительно» (ничего не скрываем).
  const special = splitTools(profile.groupId);
  const specialFound = searchTools(profile.groupId, query);
  const extraCount = special.extra.reduce((n, g) => n + g.tools.length, 0);
  const foundCount = found.length + (toolMatches ? 1 : 0) + (calcMatches ? 1 : 0) + specialFound.length;

  const subtitle = `${calcCountLabel(CALCULATORS.length)}${withTools ? ' и инструменты' : ''}`;

  return (
    <LargeTitleScreen tab="calc" title="Расчёты" subtitle={subtitle} keyboardShouldPersistTaps="handled">
      {!searching && (
        <>
          {/* Крупные карточки: главное — в одно нажатие. Балка — у групп, для которых она «своя» (РПЗС). */}
          {/* Калькулятор — рядом с балкой (у РПЗС) или крупно первым (у остальных групп). */}
          {special.mine.length > 0 ? (
            <HeroRow>
              <HeroCard
                size="compact"
                icon="beam"
                color={HeroColors.orange}
                title="Стальная балка"
                subtitle="Изгиб, срез, прогиб, PDF"
                onPress={() => router.push(special.mine[0].href)}
              />
              <HeroCard
                size="compact"
                icon="calculator"
                color={HeroColors.blue}
                title="Калькулятор"
                subtitle="Обычный, инженерный, по фото"
                onPress={() => router.push('/calculator')}
              />
            </HeroRow>
          ) : (
            <HeroCard
              icon="calculator"
              color={HeroColors.blue}
              title="Калькулятор"
              subtitle="Обычный и инженерный. «Решить по фото» — ИИ переписывает пример, считает калькулятор"
              onPress={() => router.push('/calculator')}
            />
          )}
          <HeroRow>
            {withTools ? (
              <HeroCard
                size="compact"
                icon="document-text"
                color={HeroColors.red}
                title="Фото в PDF"
                subtitle="Камера или галерея — один PDF"
                onPress={() => router.push('/scan')}
              />
            ) : (
              <HeroCard
                size="compact"
                icon="cube"
                color={HeroColors.teal}
                title="Объём бетона"
                subtitle="Плита и фундаменты, площади"
                onPress={() => openTopic('geometry')}
              />
            )}
            <HeroCard
              size="compact"
              icon="swap-horizontal"
              color={HeroColors.green}
              title="Перевод единиц"
              subtitle="кН ↔ тс ↔ кгс, МПа"
              onPress={() => openTopic('units')}
            />
          </HeroRow>
        </>
      )}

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
              icon={NORMS_CALC_STYLE.icon}
              color={NORMS_CALC_STYLE.color}
              title={t.title}
              subtitle={special.mine.includes(t) ? t.text : `${specialtyName(t)} · ${t.text}`}
              onPress={() => router.push(t.href)}
            />
          ))}
          {calcMatches && <CalculatorRow />}
          {toolMatches && (
            <ListRow
              key="scan"
              icon={TOOLS_STYLE.icon}
              color={TOOLS_STYLE.color}
              title="Фото в PDF"
              subtitle="Страницы с камеры или из галереи — в один PDF"
              onPress={() => router.push('/scan')}
            />
          )}
          {found.map((c) => (
            <ListRow key={c.id} icon={TOPIC_STYLE[c.topic].icon} color={TOPIC_STYLE[c.topic].color} title={c.title} subtitle={c.description} onPress={() => openCalc(c)} />
          ))}
        </ListSection>
      ) : (
        <>
          {special.mine.length > 0 && (
            <ListSection header="По нормам РК" description={NORMS_CALC_STYLE.description} tint={NORMS_CALC_STYLE.color}>
              {special.mine.map((t) => (
                <ListRow key={t.id} icon={NORMS_CALC_STYLE.icon} title={t.title} subtitle={t.text} onPress={() => router.push(t.href)} />
              ))}
            </ListSection>
          )}

          {tiles.map((t) => (
            <ListSection
              key={t.topic.id}
              header={t.topic.name}
              description={TOPIC_STYLE[t.topic.id].description}
              tint={TOPIC_STYLE[t.topic.id].color}>
              {t.calcs.map((c) => (
                <ListRow key={c.id} icon={TOPIC_STYLE[t.topic.id].icon} title={c.title} onPress={() => openCalc(c)} />
              ))}
            </ListSection>
          ))}

          {/* «Инструменты»: калькулятор — везде; «Фото в PDF» — только в приложении на телефоне. */}
          <ListSection header="Инструменты" description={TOOLS_STYLE.description} tint={TOOLS_STYLE.color}>
            <CalculatorRow />
            {withTools && (
              <ListRow
                key="scan"
                icon={TOOLS_STYLE.icon}
                title="Фото в PDF"
                subtitle="Страницы с камеры или из галереи — в один PDF"
                onPress={() => router.push('/scan')}
              />
            )}
          </ListSection>

          {extraCount > 0 && (
            <ExtraBlock
              open={extraOpen}
              onToggle={() => setExtraOpen((v) => !v)}
              subtitle={special.extra.map((g) => `${g.name} · ${g.tools.length}`).join(', ')}>
              {special.extra.map((g) => (
                <ListSection key={g.name} header={g.name} tint={TileColors.gray}>
                  {g.tools.map((t) => (
                    <ListRow key={t.id} icon={NORMS_CALC_STYLE.icon} title={t.title} subtitle={t.text} onPress={() => router.push(t.href)} />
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

/** «Калькулятор» в «Инструментах» и в поиске. Считает код; «С фото» — ИИ только переписывает выражение. */
function CalculatorRow() {
  return (
    <ListRow
      key="calculator"
      icon="calculator"
      color={TileColors.orange}
      title="Калькулятор"
      subtitle="Обычный и инженерный, решение по фото"
      onPress={() => router.push('/calculator')}
    />
  );
}
