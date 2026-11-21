import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { isRole, ROLE_LABELS } from '@/profile/profile';
import { SPECIALTIES, type SpecialtyId } from '@/profile/specialties';
import { parseOnboardingMode, useFinishOnboarding } from '@/profile/use-finish-onboarding';

export default function SpecialtyScreen() {
  const params = useLocalSearchParams<{ role?: string; mode?: string }>();
  const role = params.role;
  const mode = parseOnboardingMode(params.mode);
  const finish = useFinishOnboarding();
  const [isSaving, setIsSaving] = useState(false);

  // Сюда попадают только с экрана выбора роли. Если роли нет — возвращаемся туда.
  if (!isRole(role)) return <Redirect href="/welcome" />;

  async function chooseSpecialty(specialtyId: SpecialtyId) {
    if (isSaving) return;

    // Студенту дальше нужно выбрать курс.
    if (role === 'student') {
      router.push({ pathname: '/course', params: { specialtyId, mode } });
      return;
    }

    // Специалист: профиль готов.
    setIsSaving(true);
    await finish({ role: 'specialist', specialtyId }, mode);
  }

  return (
    <ThemedView style={styles.container}>
      {/* automatic: iOS сама отступает под полупрозрачную шапку и safe area */}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ThemedText themeColor="textSecondary">
          {ROLE_LABELS[role]}. Выберите специальность:
        </ThemedText>

        {SPECIALTIES.map((s) => (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            disabled={isSaving}
            onPress={() => chooseSpecialty(s.id)}
            style={({ pressed }) => pressed && styles.pressed}>
            <ThemedView type="backgroundElement" style={styles.row}>
              <ThemedText type="smallBold" style={styles.rowTitle}>
                {s.shortName}
              </ThemedText>
              {s.fullName !== null && (
                <ThemedText type="small" themeColor="textSecondary">
                  {s.fullName}
                </ThemedText>
              )}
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
