import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ChoiceRow } from '@/components/choice-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { findSchool } from '@/profile/groups';
import {
  parseOnboardingMode,
  useContinueAfterGroup,
  useOnboardingBase,
} from '@/profile/use-finish-onboarding';

/** Шаг 2 из выбора группы: группа внутри выбранной школы. */
export default function GroupScreen() {
  const params = useLocalSearchParams<{ schoolId?: string; role?: string; mode?: string }>();
  const mode = parseOnboardingMode(params.mode);
  const base = useOnboardingBase(mode, params.role);
  const continueAfterGroup = useContinueAfterGroup();
  const [isSaving, setIsSaving] = useState(false);

  const school = params.schoolId ? findSchool(params.schoolId) : undefined;
  if (base === null || !school) return <Redirect href="/welcome" />;

  async function chooseGroup(groupId: string) {
    if (isSaving || base === null) return;
    setIsSaving(true);
    await continueAfterGroup(base, groupId, mode);
    setIsSaving(false);
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Группа' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ThemedText themeColor="textSecondary">{school.name}. Выберите группу:</ThemedText>
        {school.groups.map((g, i) => (
          <ChoiceRow key={g.id} index={i} title={g.name} disabled={isSaving} onPress={() => chooseGroup(g.id)} />
        ))}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.two },
});
