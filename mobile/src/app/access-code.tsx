/**
 * «Код доступа к ИИ» (веб-версия: сервер в интернете, на Render).
 *  - mode 'first' — один раз при первом входе: «Проверить и сохранить» или «Пропустить — без ИИ»;
 *  - mode 'edit' — из Профиля: сменить или удалить код.
 * Код проверяет сервер (/api/access-check, Gemini не вызывается). Без кода работают расчёты и нормы;
 * ИИ-чат, «Объяснить с ИИ» и распознавание фото — только с кодом.
 */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { checkAccessCode } from '@/chat/client';
import { useServerAddress } from '@/chat/use-server-address';
import { goBackOr, resetTo } from '@/navigation/safe-nav';
import { ACCESS_CODE_MAX } from '@/settings/settings';
import { useSettings } from '@/settings/settings-context';

export default function AccessCodeScreen() {
  const theme = useTheme();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isFirst = mode === 'first';
  const { settings, updateSettings } = useSettings();
  const address = useServerAddress();
  const [code, setCode] = useState(settings.accessCode);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null);

  function leave() {
    // Первый вход: дальше решает стартовый экран (приветствие или главная). Из Профиля — назад.
    if (isFirst) resetTo(router, '/');
    else goBackOr(router, '/profile');
  }

  async function save() {
    if (busy) return;
    if (code.trim() === '') {
      setMessage({ tone: 'error', text: 'Введите код.' });
      return;
    }
    if (!address.ok) {
      setMessage({ tone: 'error', text: address.message });
      return;
    }
    setBusy(true);
    setMessage(null);
    const r = await checkAccessCode(address.url, code);
    setBusy(false);
    if (!r.ok) {
      haptic.error();
      setMessage({ tone: 'error', text: r.message });
      return;
    }
    haptic.success();
    updateSettings({ accessCode: code.trim(), accessAsked: true });
    setMessage({ tone: 'ok', text: r.required ? 'Код подходит. ИИ включён.' : 'Этому серверу код не нужен — ИИ работает и так.' });
    leave();
  }

  function skip() {
    updateSettings({ accessAsked: true });
    leave();
  }

  function remove() {
    updateSettings({ accessCode: '', accessAsked: true });
    leave();
  }

  return (
    <ThemedView style={styles.container}>
      {/* Первый вход: назад идти некуда — только «Проверить» или «Пропустить». */}
      <Stack.Screen options={{ title: 'Код доступа', ...(isFirst ? { headerLeft: () => null, gestureEnabled: false } : {}) }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <ThemedText type="subtitle">Код доступа к ИИ</ThemedText>
        <ThemedText themeColor="textSecondary">
          Код даёт автор приложения. С ним работают ИИ-чат по нормам, «Объяснить с ИИ» и распознавание фото.
          Без кода работают расчёты, нормы и всё остальное.
        </ThemedText>

        <View style={styles.field}>
          <ThemedText type="small" themeColor="textSecondary">
            Код
          </ThemedText>
          <TextInput
            accessibilityLabel="Код доступа"
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            value={code}
            onChangeText={(t) => {
              setCode(t);
              setMessage(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            maxLength={ACCESS_CODE_MAX}
            placeholder="Например, kazgasa-…"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="done"
            onSubmitEditing={save}
          />
          {message && (
            <ThemedText type="small" style={{ color: message.tone === 'error' ? theme.danger : theme.success }}>
              {message.text}
            </ThemedText>
          )}
        </View>

        <PressableScale
          accessibilityRole="button"
          disabled={busy}
          onPress={save}
          style={[styles.primary, { backgroundColor: theme.primary }]}>
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <ThemedText type="smallBold" style={styles.primaryText}>
              Проверить и сохранить
            </ThemedText>
          )}
        </PressableScale>

        {isFirst ? (
          <PressableScale accessibilityRole="button" onPress={skip} style={styles.secondary}>
            <ThemedText type="smallBold" style={{ color: theme.tint }}>
              Пропустить — без ИИ
            </ThemedText>
          </PressableScale>
        ) : (
          settings.accessCode !== '' && (
            <PressableScale accessibilityRole="button" onPress={remove} style={styles.secondary}>
              <ThemedText type="smallBold" style={{ color: theme.danger }}>
                Удалить код
              </ThemedText>
            </PressableScale>
          )
        )}

        <ThemedText type="small" themeColor="textSecondary">
          Не больше 30 запросов к ИИ в час с одного устройства. Код хранится только{' '}
          {Platform.OS === 'web' ? 'в этом браузере' : 'на этом устройстве'}.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
  field: { gap: Spacing.one },
  input: { fontSize: 18, paddingVertical: Spacing.three, paddingHorizontal: Spacing.three, borderRadius: 10 },
  primary: { paddingVertical: Spacing.three, borderRadius: Radius.md, alignItems: 'center' },
  primaryText: { color: '#FFFFFF', fontSize: 17 },
  secondary: { paddingVertical: Spacing.three, alignItems: 'center' },
});
