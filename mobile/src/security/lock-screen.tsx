/**
 * Экран ввода кода при запуске. Показывается вместо всего приложения, пока код не введён.
 */

import { useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PinPad } from '@/components/pin-pad';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

import { usePin } from './pin-context';

export function LockScreen() {
  const { unlock, resetEverything } = usePin();
  const [message, setMessage] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  async function handleComplete(pin: string) {
    setIsChecking(true);
    const ok = await unlock(pin);
    setIsChecking(false);
    if (!ok) setMessage('Неверный код, попробуйте ещё раз');
  }

  function askReset() {
    Alert.alert(
      'Сбросить код?',
      'Будут удалены код и все данные приложения на этом телефоне: профиль, расписание, дела, дедлайны. Отменить это нельзя.',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Удалить всё', style: 'destructive', onPress: () => resetEverything() },
      ],
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="subtitle" style={styles.appName}>
          StructCheck AI
        </ThemedText>

        <PinPad
          title="Введите код"
          message={message}
          disabled={isChecking}
          onComplete={handleComplete}
        />

        <Pressable accessibilityRole="button" onPress={askReset} style={styles.forgot}>
          <ThemedText type="linkPrimary">Забыли код? Сбросить</ThemedText>
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
    paddingHorizontal: Spacing.four,
  },
  appName: { textAlign: 'center' },
  forgot: { padding: Spacing.two },
});
