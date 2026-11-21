import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';

import { PinPad } from '@/components/pin-pad';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { confirmPin } from '@/security/pin';
import { usePin } from '@/security/pin-context';

/** Установка кода: ввести 4 цифры, затем повторить их для подтверждения. */
export default function PinSetupScreen() {
  const { enablePin } = usePin();
  const [first, setFirst] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleComplete(pin: string) {
    if (first === null) {
      setFirst(pin);
      setMessage(null);
      return;
    }

    const result = confirmPin(first, pin);
    if (!result.ok) {
      setFirst(null);
      setMessage('Коды не совпали. Придумайте код заново');
      return;
    }

    setIsSaving(true);
    try {
      await enablePin(result.pin);
      router.back();
    } catch {
      setIsSaving(false);
      setFirst(null);
      Alert.alert('Не удалось сохранить код', 'Попробуйте ещё раз.');
    }
  }

  return (
    <ThemedView style={styles.container}>
      {/* automatic: iOS сама отступает под полупрозрачную шапку и safe area */}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <PinPad
          title={first === null ? 'Придумайте код из 4 цифр' : 'Повторите код'}
          message={message}
          disabled={isSaving}
          onComplete={handleComplete}
        />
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
  content: { padding: Spacing.four, gap: Spacing.four, alignItems: 'center' },
  hint: { textAlign: 'center' },
});
