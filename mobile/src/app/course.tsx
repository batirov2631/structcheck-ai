import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { COURSES, courseLabel, type Course } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';
import { getSpecialty, isSpecialtyId } from '@/profile/specialties';

/** Выбор курса — только для студента, после выбора специальности. */
export default function CourseScreen() {
  const { specialtyId } = useLocalSearchParams<{ specialtyId?: string }>();
  const { setProfile } = useProfile();
  const [isSaving, setIsSaving] = useState(false);

  if (!isSpecialtyId(specialtyId)) return <Redirect href="/welcome" />;

  async function chooseCourse(course: Course) {
    if (isSaving || !isSpecialtyId(specialtyId)) return;
    setIsSaving(true);
    // После сохранения навигатор сам откроет главную (см. _layout.tsx).
    await setProfile({ role: 'student', specialtyId, course });
  }

  return (
    <ThemedView style={styles.container}>
      {/* automatic: iOS сама отступает под полупрозрачную шапку и safe area */}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ThemedText themeColor="textSecondary">
          Студент · {getSpecialty(specialtyId).shortName}. Выберите курс:
        </ThemedText>

        {COURSES.map((course) => (
          <Pressable
            key={String(course)}
            accessibilityRole="button"
            disabled={isSaving}
            onPress={() => chooseCourse(course)}
            style={({ pressed }) => pressed && styles.pressed}>
            <ThemedView type="backgroundElement" style={styles.row}>
              <ThemedText type="smallBold" style={styles.rowTitle}>
                {courseLabel(course)}
              </ThemedText>
            </ThemedView>
          </Pressable>
        ))}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: Spacing.four,
    gap: Spacing.two,
  },
  row: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderRadius: 12,
  },
  rowTitle: { fontSize: 18, lineHeight: 24 },
  pressed: { opacity: 0.6 },
});
