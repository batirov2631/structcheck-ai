/**
 * Заглушка экрана в веб-версии: функция работает только в приложении на телефоне (Expo Go).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function WebOnlyInApp({ feature }: { feature: string }) {
  const theme = useTheme();
  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: feature.replace(/[«»]/g, '') }} />
      <View style={styles.content}>
        <Ionicons name="phone-portrait-outline" size={40} color={theme.tint} />
        <ThemedText type="smallBold" style={styles.center}>
          {feature} работает только в приложении на телефоне
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          В веб-версии эта функция скрыта: ей нужны файлы на устройстве. Откройте StructCheck AI в Expo Go.
        </ThemedText>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: Spacing.four },
  center: { textAlign: 'center' },
});
