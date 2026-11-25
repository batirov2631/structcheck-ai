import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DisclaimerBanner } from '@/components/disclaimer-banner';
import { haptic } from '@/hooks/haptics';
import { AnimatedCheck, FadeInItem, PressableScale } from '@/components/motion';
import { SourceButton } from '@/components/source-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  findTopic,
  GUIDE,
  parseChecked,
  serializeChecked,
  toggleChecked,
  type DraftingTopic,
} from '@/norms/drafting';

import { appAlert } from '@/components/app-alert';
const CHECKLIST_KEY = 'structcheck.drafting-checklist';

/** Одна тема памятки по оформлению. */
export default function DraftingTopicScreen() {
  const { topic: topicId } = useLocalSearchParams<{ topic?: string }>();
  const topic = topicId ? findTopic(GUIDE, topicId) : undefined;

  if (!topic) {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Тема не найдена.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: topic.title }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <DisclaimerBanner text={GUIDE.meta.disclaimer} />

        {topic.standard && (
          <ThemedText type="small" themeColor="textSecondary">
            По: {topic.standard}
          </ThemedText>
        )}

        {topic.table && <TopicTable table={topic.table} />}
        {topic.points && <Points points={topic.points} />}
        {topic.forms && <Forms forms={topic.forms} />}
        {topic.fields && <Fields fields={topic.fields} />}
        {topic.check && <Checklist items={topic.check} />}
        {topic.sources && <Sources sources={topic.sources} topicTitle={topic.title} />}
      </ScrollView>
    </ThemedView>
  );
}

function TopicTable({ table }: { table: NonNullable<DraftingTopic['table']> }) {
  const theme = useTheme();
  return (
    <ThemedView type="backgroundElement" style={styles.table}>
      <View style={[styles.tableRow, { borderBottomColor: theme.backgroundSelected }]}>
        {table.columns.map((c) => (
          <ThemedText key={c} type="smallBold" style={styles.tableCell}>
            {c}
          </ThemedText>
        ))}
      </View>
      {table.rows.map((row, i) => (
        <View
          key={i}
          style={[
            styles.tableRow,
            i < table.rows.length - 1 && { borderBottomColor: theme.backgroundSelected },
          ]}>
          {row.map((cell, j) => (
            <ThemedText key={j} type="small" style={styles.tableCell}>
              {cell}
            </ThemedText>
          ))}
        </View>
      ))}
    </ThemedView>
  );
}

function Points({ points }: { points: string[] }) {
  return (
    <View style={styles.block}>
      {points.map((p, i) => (
        <View key={i} style={styles.bullet}>
          <ThemedText type="small">•</ThemedText>
          <ThemedText type="small" style={styles.flex}>
            {p}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

function Forms({ forms }: { forms: NonNullable<DraftingTopic['forms']> }) {
  return (
    <View style={styles.block}>
      <ThemedText type="smallBold" style={styles.blockTitle}>
        Формы основной надписи
      </ThemedText>
      {forms.map((f) => (
        <ThemedView key={f.form} type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold">{f.form}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {f.useFor}
          </ThemedText>
        </ThemedView>
      ))}
    </View>
  );
}

function Fields({ fields }: { fields: NonNullable<DraftingTopic['fields']> }) {
  const theme = useTheme();
  return (
    <View style={styles.block}>
      <ThemedText type="smallBold" style={styles.blockTitle}>
        Графы штампа
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.table}>
        {fields.map((f, i) => (
          <View
            key={String(f.n)}
            style={[
              styles.fieldRow,
              i < fields.length - 1 && { borderBottomColor: theme.backgroundSelected },
            ]}>
            <ThemedText type="smallBold" style={styles.fieldNumber}>
              {f.n}
            </ThemedText>
            <ThemedText type="small" style={styles.flex}>
              {f.what}
            </ThemedText>
          </View>
        ))}
      </ThemedView>
    </View>
  );
}

function Checklist({ items }: { items: string[] }) {
  const theme = useTheme();
  const [checked, setChecked] = useState<string[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(CHECKLIST_KEY)
      .catch(() => null)
      .then((raw) => setChecked(parseChecked(raw, items)));
  }, [items]);

  function save(next: string[]) {
    setChecked(next);
    AsyncStorage.setItem(CHECKLIST_KEY, serializeChecked(next)).catch(() => {});
  }

  function askReset() {
    appAlert('Новый лист?', 'Все галочки будут сняты.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Снять галочки', style: 'destructive', onPress: () => save([]) },
    ]);
  }

  const doneCount = items.filter((i) => checked.includes(i)).length;

  return (
    <View style={styles.block}>
      <ThemedText type="smallBold" style={styles.blockTitle}>
        Отмечено: {doneCount} из {items.length}
        {doneCount === items.length ? ' — лист готов к сдаче' : ''}
      </ThemedText>
      {items.map((item, i) => {
        const isChecked = checked.includes(item);
        return (
          <FadeInItem key={item} index={i}>
            <PressableScale
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isChecked }}
              onPress={() => {
                haptic.tick();
                save(toggleChecked(checked, item));
              }}>
              <ThemedView type="backgroundElement" style={styles.checkRow}>
                <AnimatedCheck
                  checked={isChecked}
                  checkedColor={theme.tint}
                  uncheckedColor={theme.textSecondary}
                />
                <ThemedText
                  type="small"
                  themeColor={isChecked ? 'textSecondary' : 'text'}
                  style={styles.flex}>
                  {item}
                </ThemedText>
              </ThemedView>
            </PressableScale>
          </FadeInItem>
        );
      })}
      {doneCount > 0 && (
        <Pressable accessibilityRole="button" onPress={askReset} style={styles.resetButton}>
          <ThemedText type="smallBold" style={{ color: theme.tint }}>
            Новый лист — снять все галочки
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

function Sources({ sources, topicTitle }: { sources: string[]; topicTitle: string }) {
  return (
    <View style={styles.block}>
      <ThemedText type="smallBold" style={styles.blockTitle}>
        {sources.length === 1 ? 'Источник' : 'Источники'}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Нужен интернет.
      </ThemedText>
      {sources.map((s, i) => (
        <SourceButton
          key={s}
          url={s}
          label={sources.length === 1 ? 'Открыть источник' : `Открыть источник ${i + 1}`}
          title={topicTitle}
          fileId={`drafting-${i + 1}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.four },
  flex: { flex: 1 },
  block: { gap: Spacing.two },
  blockTitle: { fontSize: 16 },
  card: { padding: Spacing.three, borderRadius: 14, gap: 2 },
  table: { borderRadius: 14, overflow: 'hidden' },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'transparent',
  },
  tableCell: { flex: 1 },
  fieldRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'transparent',
  },
  fieldNumber: { width: 44 },
  bullet: { flexDirection: 'row', gap: Spacing.two },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 14,
  },
  resetButton: { paddingVertical: Spacing.three, alignItems: 'center' },
  pressed: { opacity: 0.6 },
});
