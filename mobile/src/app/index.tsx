import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { ROLE_LABELS } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';
import { getSpecialty } from '@/profile/specialties';

/** Временная главная: показывает выбранный профиль. Настоящая главная будет позже. */
export default function HomeScreen() {
  const { profile, resetProfile } = useProfile();

  // Без профиля навигатор сюда не пускает; проверка нужна для TypeScript.
  if (profile === null) return null;

  return (
    <ThemedView style={styles.container}>
      {/* automatic: iOS сама отступает под полупрозрачную шапку и safe area */}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ThemedText themeColor="textSecondary">Вы вошли как</ThemedText>
        <ThemedText type="subtitle">
          {ROLE_LABELS[profile.role]} · {getSpecialty(profile.specialtyId).shortName}
        </ThemedText>

        <Pressable
          accessibilityRole="button"
          onPress={resetProfile}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <ThemedView type="backgroundElement" style={styles.buttonInner}>
            <ThemedText type="smallBold">Сменить роль</ThemedText>
          </ThemedView>
        </Pressable>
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
  button: { marginTop: Spacing.four, alignSelf: 'flex-start' },
  buttonInner: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderRadius: 12,
  },
  pressed: { opacity: 0.6 },
});
