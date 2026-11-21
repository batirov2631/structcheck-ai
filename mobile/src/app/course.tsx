import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ChoiceRow } from '@/components/choice-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { groupLabel, isGroupId } from '@/profile/groups';
import { COURSES, courseLabel, type Course } from '@/profile/profile';
import { parseOnboardingMode, useFinishOnboarding } from '@/profile/use-finish-onboarding';

/** Шаг 3: курс — только для студента, после выбора группы. */
export default function CourseScreen() {
  const params = useLocalSearchParams<{ groupId?: string; mode?: string }>();
  const groupId = params.groupId;
  const mode = parseOnboardingMode(params.mode);
  const finish = useFinishOnboarding();
  const [isSaving, setIsSaving] = useState(false);

  if (!isGroupId(groupId)) return <Redirect href="/welcome" />;

  async function chooseCourse(course: Course) {
    if (isSaving || !isGroupId(groupId)) return;
    setIsSaving(true);
    await finish({ role: 'student', groupId, course }, mode);
    setIsSaving(false);
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ThemedText themeColor="textSecondary">
          Студент · {groupLabel(groupId)}. Выберите курс:
        </ThemedText>
        {COURSES.map((course, i) => (
          <ChoiceRow
            key={String(course)}
            index={i}
            title={courseLabel(course)}
            disabled={isSaving}
            onPress={() => chooseCourse(course)}
          />
        ))}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.two },
});
