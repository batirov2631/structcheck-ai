/**
 * Импорт расписания из текста: вставить скопированное расписание → «Распознать» → экран проверки.
 * Текст уходит на сервер (/api/schedule) и нигде не сохраняется.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { TypingDots } from '@/components/reveal';
import { IMPORT_PRIVACY_NOTE } from '@/components/schedule-import-menu';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, SYSTEM_FONT } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { useServerAddress } from '@/chat/use-server-address';
import { importSchedule, setPendingImport } from '@/schedule/import-client';

const MAX_TEXT = 8000;

export default function ScheduleImportTextScreen() {
  const theme = useTheme();
  const address = useServerAddress();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSend = text.trim().length >= 10 && !busy;

  async function recognize() {
    if (!canSend) return;
    if (!address.ok) {
      setError(address.message);
      return;
    }
    setError(null);
    setBusy(true);
    const outcome = await importSchedule(address.url, { text: text.trim() });
    setBusy(false);
    if (!outcome.ok) {
      haptic.error();
      setError(outcome.message);
      return;
    }
    haptic.success();
    setPendingImport(outcome.drafts);
    router.replace('/schedule-import');
  }

  return (
    <ThemedView style={styles.flex}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.lead}>
          Скопируйте расписание с сайта вуза, из чата или документа и вставьте сюда. ИИ разложит его по дням — вы проверите
          перед сохранением.
        </ThemedText>
        <TextInput
          accessibilityLabel="Текст расписания"
          style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
          value={text}
          onChangeText={(t) => {
            setText(t);
            setError(null);
          }}
          placeholder={'Вставьте расписание, например:\nПонедельник\n08:30–09:50 Строительная механика (лекция), ауд. 305'}
          placeholderTextColor={theme.textSecondary}
          multiline
          maxLength={MAX_TEXT}
          textAlignVertical="top"
          editable={!busy}
        />
        <ThemedText type="small" themeColor="textSecondary" style={styles.counter}>
          {text.length} / {MAX_TEXT}
        </ThemedText>
        <View style={styles.note}>
          <Ionicons name="lock-closed" size={14} color={theme.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.flexShrink}>
            {IMPORT_PRIVACY_NOTE}.
          </ThemedText>
        </View>
        {error && (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {error}
          </ThemedText>
        )}
        <PressableScale
          accessibilityRole="button"
          disabled={!canSend}
          onPress={recognize}
          style={[styles.button, { backgroundColor: theme.primary }, !canSend && styles.disabled]}>
          {busy ? <TypingDots color="#FFFFFF" size={6} /> : null}
          <ThemedText type="smallBold" style={styles.buttonText}>
            {busy ? 'ИИ распознаёт…' : 'Распознать'}
          </ThemedText>
        </PressableScale>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  content: { padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six },
  lead: { paddingHorizontal: Spacing.one },
  input: {
    minHeight: 260,
    fontSize: 16,
    lineHeight: 22,
    padding: Spacing.three,
    borderRadius: 12,
    fontFamily: SYSTEM_FONT,
  },
  counter: { textAlign: 'right', paddingHorizontal: Spacing.one },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.one },
  button: {
    minHeight: 50,
    borderRadius: 12,
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  disabled: { opacity: 0.45 },
});
