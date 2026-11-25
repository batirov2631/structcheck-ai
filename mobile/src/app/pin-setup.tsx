import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { HeaderBackButton } from '@/components/header-back-button';
import { haptic } from '@/hooks/haptics';
import { PinPad } from '@/components/pin-pad';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { confirmPin } from '@/security/pin';
import { usePin } from '@/security/pin-context';
import { goBackOr } from '@/navigation/safe-nav';

import { appAlert } from '@/components/app-alert';
/**
 * Установка кода: шаг 1 — придумать 4 цифры, шаг 2 — повторить.
 * «Назад» на шаге 2 возвращает к шагу 1, на шаге 1 — в профиль.
 */
export default function PinSetupScreen() {
  const { enablePin } = usePin();
  const [first, setFirst] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const isSecondStep = first !== null;

  function goBack() {
    if (isSecondStep) {
      setFirst(null);
      setMessage(null);
      return;
    }
    goBackOr(router, '/profile');
  }

  async function handleComplete(pin: string) {
    if (first === null) {
      setFirst(pin);
      setMessage(null);
      return true;
    }

    const result = confirmPin(first, pin);
    if (!result.ok) {
      setFirst(null);
      haptic.error();
      setMessage('Коды не совпали. Придумайте код заново');
      return false;
    }

    try {
      await enablePin(result.pin);
      haptic.success();
      goBackOr(router, '/profile');
      return true;
    } catch {
      setFirst(null);
      appAlert('Не удалось сохранить код', 'Попробуйте ещё раз.');
      return false;
    }
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderBackButton onPress={goBack} />,
          // На шаге 2 свайп от края не закрывает экран — назад только кнопкой (к шагу 1).
          gestureEnabled: !isSecondStep,
        }}
      />
      {/* automatic: iOS сама отступает под полупрозрачную шапку и safe area */}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={styles.center}>
          <PinPad
            title={isSecondStep ? 'Повторите код' : 'Придумайте код из 4 цифр'}
            message={message ?? (isSecondStep ? 'Шаг 2 из 2' : 'Шаг 1 из 2')}
            onComplete={handleComplete}
          />
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          Это защита от случайного доступа, а не банковская безопасность. Если забудете код, его
          можно сбросить на экране входа, но тогда удалятся все данные приложения.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flexGrow: 1, padding: Spacing.four, gap: Spacing.four },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  hint: { textAlign: 'center' },
});
