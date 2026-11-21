import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { profileSummary } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';

/** Временная главная: показывает выбранный профиль. На этапе 2 появятся вкладки. */
export default function HomeScreen() {
  const { profile } = useProfile();

  // Без профиля навигатор сюда не пускает; проверка нужна для TypeScript.
  if (profile === null) return null;

  return (
    <ThemedView style={styles.container}>
      {/* automatic: iOS сама отступает под полупрозрачную шапку и safe area */}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ThemedText themeColor="textSecondary">Вы вошли как</ThemedText>
        <ThemedText type="smallBold" style={styles.summary}>
          {profileSummary(profile)}
        </ThemedText>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/profile')}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <ThemedView type="backgroundElement" style={styles.buttonInner}>
            <ThemedText type="smallBold">Профиль</ThemedText>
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
  summary: { fontSize: 24, lineHeight: 32 },
  button: { marginTop: Spacing.four, alignSelf: 'flex-start' },
  buttonInner: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderRadius: 12,
  },
  pressed: { opacity: 0.6 },
});
