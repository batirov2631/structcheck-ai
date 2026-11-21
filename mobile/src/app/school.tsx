import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ChoiceRow } from '@/components/choice-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { OTHER_GROUP, SCHOOLS } from '@/data/schools';
import { ROLE_LABELS } from '@/profile/profile';
import {
  parseOnboardingMode,
  useContinueAfterGroup,
  useOnboardingBase,
} from '@/profile/use-finish-onboarding';

/** Шаг 1 из выбора группы: школа (или «Другое» — сразу без школы). */
export default function SchoolScreen() {
  const params = useLocalSearchParams<{ role?: string; mode?: string }>();
  const mode = parseOnboardingMode(params.mode);
  const base = useOnboardingBase(mode, params.role);
  const continueAfterGroup = useContinueAfterGroup();
  const [isSaving, setIsSaving] = useState(false);

  if (base === null) return <Redirect href="/welcome" />;
  const isRegroup = mode === 'regroup';

  async function chooseOther() {
    if (isSaving || base === null) return;
    setIsSaving(true);
    await continueAfterGroup(base, OTHER_GROUP.id, mode);
    setIsSaving(false);
  }

  return (
    <ThemedView style={styles.container}>
      {isRegroup && (
        // После обновления списка групп идти назад некуда.
        <Stack.Screen options={{ headerLeft: () => null, headerBackVisible: false, gestureEnabled: false }} />
      )}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        {isRegroup ? (
          <ThemedView type="backgroundElement" style={styles.notice}>
            <ThemedText type="smallBold">Список групп обновился</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Выберите школу и группу ещё раз. Роль, курс, код входа, расписание и дела сохранятся.
            </ThemedText>
          </ThemedView>
        ) : (
          <ThemedText themeColor="textSecondary">{ROLE_LABELS[base.role]}. Выберите школу:</ThemedText>
        )}

        {SCHOOLS.map((s, i) => (
          <ChoiceRow
            key={s.id}
            index={i}
            title={s.name}
            subtitle={s.groups.map((g) => g.name).join(', ')}
            disabled={isSaving}
            onPress={() =>
              router.push({
                pathname: '/group',
                params: { schoolId: s.id, mode, role: base.role },
              })
            }
          />
        ))}
        <ChoiceRow
          index={SCHOOLS.length}
          title={OTHER_GROUP.name}
          subtitle="Моей школы или группы нет в списке"
          disabled={isSaving}
          onPress={chooseOther}
        />
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.two },
  notice: { padding: Spacing.three, borderRadius: 12, gap: Spacing.one, marginBottom: Spacing.two },
});
