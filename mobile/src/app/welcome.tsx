import { router, Stack, useCanGoBack, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { withBackButton } from '@/components/header-back-button';
import { Logo } from '@/components/logo';
import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { ROLE_LABELS, type Role } from '@/profile/profile';
import { parseOnboardingMode } from '@/profile/use-finish-onboarding';

const ROLE_HINTS: Record<Role, string> = {
  student: 'Учусь в вузе или колледже',
  specialist: 'Работаю в строительной отрасли',
};

const ROLES: Role[] = ['student', 'specialist'];

export default function WelcomeScreen() {
  const canGoBack = useCanGoBack();
  const mode = parseOnboardingMode(useLocalSearchParams<{ mode?: string }>().mode);
  const isEdit = mode === 'edit';

  function chooseRole(role: Role) {
    router.push({ pathname: '/school', params: { role, mode } });
  }

  return (
    <ThemedView style={styles.container}>
      {/* При смене роли — шапка «Смена роли». При первом входе стрелка ведёт к аватару;
          если вход начали с этого экрана (имя и аватар уже выбраны раньше), назад идти некуда. */}
      {isEdit ? (
        <Stack.Screen options={{ headerShown: true, title: 'Смена роли', ...withBackButton }} />
      ) : (
        canGoBack && <Stack.Screen options={{ headerShown: true, title: '', ...withBackButton }} />
      )}
      <SafeAreaView style={styles.safeArea}>
        {!isEdit && (
          <FadeInItem style={styles.brand}>
            <Logo size={64} />
            <ThemedText type="subtitle">StructCheck AI</ThemedText>
          </FadeInItem>
        )}
        <ThemedText themeColor="textSecondary" style={styles.question}>
          Кто вы?
        </ThemedText>

        {ROLES.map((role, i) => (
          <FadeInItem key={role} index={i + 1}>
            <PressableScale accessibilityRole="button" onPress={() => chooseRole(role)}>
              <ThemedView type="backgroundElement" style={styles.card}>
                <ThemedText type="smallBold" style={styles.cardTitle}>
                  {ROLE_LABELS[role]}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {ROLE_HINTS[role]}
                </ThemedText>
              </ThemedView>
            </PressableScale>
          </FadeInItem>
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
  brand: { gap: Spacing.three, marginBottom: Spacing.two },
  question: { fontSize: 20, marginBottom: Spacing.two },
  card: {
    paddingVertical: 14,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
    gap: 2,
  },
  cardTitle: { fontSize: 17, lineHeight: 22 },
});
