import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ChoiceRow } from '@/components/choice-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { ALL_SCHOOLS, type SchoolId } from '@/profile/schools';
import { ROLE_LABELS } from '@/profile/profile';
import {
  parseOnboardingMode,
  useContinueAfterSchool,
  useOnboardingBase,
} from '@/profile/use-finish-onboarding';

/** Шаг 2: школа (или «Другое»). Студенту без курса дальше — «Курс». Групп нет (2026-12-16). */
export default function SchoolScreen() {
  const params = useLocalSearchParams<{ role?: string; mode?: string }>();
  const mode = parseOnboardingMode(params.mode);
  const base = useOnboardingBase(mode, params.role);
  const continueAfterSchool = useContinueAfterSchool();
  const [isSaving, setIsSaving] = useState(false);

  if (base === null) return <Redirect href="/welcome" />;
  const isReschool = mode === 'reschool';

  async function choose(id: SchoolId) {
    if (isSaving || base === null) return;
    setIsSaving(true);
    await continueAfterSchool(base, id, mode);
    setIsSaving(false);
  }

  return (
    <ThemedView style={styles.container}>
      {isReschool && (
        // После обновления списка школ идти назад некуда.
        <Stack.Screen options={{ headerLeft: () => null, headerBackVisible: false, gestureEnabled: false }} />
      )}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        {isReschool ? (
          <ThemedView type="backgroundElement" style={styles.notice}>
            <ThemedText type="smallBold">Выберите школу</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Теперь выбирается только школа. Роль, курс, код входа, расписание и дела сохранятся.
            </ThemedText>
          </ThemedView>
        ) : (
          <ThemedText themeColor="textSecondary">{ROLE_LABELS[base.role]}. Выберите школу:</ThemedText>
        )}

        {ALL_SCHOOLS.map((s, i) => (
          <ChoiceRow
            key={s.id}
            index={i}
            title={s.name}
            subtitle={s.groups.length > 0 ? s.groups.join(', ') : 'Моей школы нет в списке'}
            disabled={isSaving}
            onPress={() => choose(s.id)}
          />
        ))}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.two },
  notice: { padding: Spacing.three, borderRadius: 14, gap: Spacing.one, marginBottom: Spacing.two },
});
