/**
 * Экран ввода кода при запуске. Показывается вместо всего приложения, пока код не введён.
 * Кнопки «Назад» здесь нет: уйти можно только введя код или сбросив его.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Logo } from '@/components/logo';
import { haptic } from '@/hooks/haptics';
import { PinPad } from '@/components/pin-pad';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

import { usePin } from './pin-context';

import { appAlert } from '@/components/app-alert';
export function LockScreen() {
  const { unlock, resetEverything } = usePin();
  const [message, setMessage] = useState<string | null>(null);

  async function handleComplete(pin: string) {
    const ok = await unlock(pin);
    if (!ok) haptic.error();
    setMessage(ok ? null : 'Неверный код, попробуйте ещё раз');
    return ok;
  }

  function askReset() {
    appAlert(
      'Сбросить код?',
      'Будут удалены код и все данные приложения на этом телефоне: профиль, расписание, дела, дедлайны, избранные нормы. Отменить это нельзя.',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Удалить всё', style: 'destructive', onPress: () => resetEverything() },
      ],
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.brand}>
          <Logo size={48} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.appName}>
            StructCheck AI
          </ThemedText>
        </View>

        <View style={styles.center}>
          <PinPad title="Введите код" message={message} onComplete={handleComplete} />
        </View>

        <Pressable accessibilityRole="button" onPress={askReset} style={styles.forgot}>
          <ThemedText type="linkPrimary">Забыли код? Сбросить</ThemedText>
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, alignItems: 'center', paddingHorizontal: Spacing.four },
  brand: { alignItems: 'center', gap: Spacing.one, marginTop: Spacing.three },
  appName: { textAlign: 'center' },
  center: { flex: 1, justifyContent: 'center' },
  forgot: { padding: Spacing.three },
});
