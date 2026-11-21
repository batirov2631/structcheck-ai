import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { ROLE_LABELS, type Role } from '@/profile/profile';

const ROLE_HINTS: Record<Role, string> = {
  student: 'Учусь в вузе или колледже',
  specialist: 'Работаю в строительной отрасли',
};

const ROLES: Role[] = ['student', 'specialist'];

export default function WelcomeScreen() {
  function chooseRole(role: Role) {
    router.push({ pathname: '/specialty', params: { role } });
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="subtitle">StructCheck AI</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.question}>
          Кто вы?
        </ThemedText>

        {ROLES.map((role) => (
          <Pressable
            key={role}
            accessibilityRole="button"
            onPress={() => chooseRole(role)}
            style={({ pressed }) => pressed && styles.pressed}>
            <ThemedView type="backgroundElement" style={styles.card}>
              <ThemedText type="smallBold" style={styles.cardTitle}>
                {ROLE_LABELS[role]}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {ROLE_HINTS[role]}
              </ThemedText>
            </ThemedView>
          </Pressable>
        ))}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  question: { fontSize: 20, marginBottom: Spacing.two },
  card: {
    padding: Spacing.four,
    borderRadius: 16,
    gap: Spacing.one,
  },
  cardTitle: { fontSize: 20, lineHeight: 28 },
  pressed: { opacity: 0.6 },
});
