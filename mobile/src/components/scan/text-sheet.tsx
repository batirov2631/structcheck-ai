/**
 * Распознанный текст страницы: можно поправить, скопировать и добавить в PDF отдельным листом.
 * Текст писал ИИ — напоминаем сверить его с фото.
 */

import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';

interface TextSheetProps {
  /** Номер страницы (с 1) — для заголовка. */
  pageNumber: number;
  text: string;
  textInPdf: boolean;
  onClose: (result: { text: string; textInPdf: boolean }) => void;
  onRetry: () => void;
}

export function TextSheet({ pageNumber, text, textInPdf, onClose, onRetry }: TextSheetProps) {
  const theme = useTheme();
  const [draft, setDraft] = useState(text);
  const [inPdf, setInPdf] = useState(textInPdf);
  const [copied, setCopied] = useState(false);

  function close() {
    onClose({ text: draft, textInPdf: inPdf && draft.trim() !== '' });
  }

  async function copy() {
    await Clipboard.setStringAsync(draft);
    haptic.success();
    setCopied(true);
  }

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <ThemedView style={styles.root}>
        <SafeAreaView style={styles.root} edges={['bottom']}>
          <View style={styles.toolbar}>
            <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={10}>
              <ThemedText style={{ color: theme.tint }}>Заново</ThemedText>
            </Pressable>
            <ThemedText type="smallBold" style={styles.title}>
              Текст страницы {pageNumber}
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={close} hitSlop={10}>
              <ThemedText type="smallBold" style={[styles.done, { color: theme.tint }]}>
                Готово
              </ThemedText>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="interactive">
            <ThemedText type="small" themeColor="textSecondary">
              Текст распознал ИИ (Gemini) — он может ошибаться в цифрах и формулах. Сверьте с фото; текст
              можно поправить прямо здесь.
            </ThemedText>
            <TextInput
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                setCopied(false);
              }}
              multiline
              scrollEnabled={false}
              accessibilityLabel="Распознанный текст"
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            />
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: theme.border }]}>
            <View style={styles.switchRow}>
              <ThemedText type="small" style={styles.flex}>
                Добавить текст в PDF (отдельным листом после фото)
              </ThemedText>
              <Switch value={inPdf} onValueChange={(v) => {
                haptic.light();
                setInPdf(v);
              }} accessibilityLabel="Добавить текст в PDF" />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={copy}
              style={({ pressed }) => [styles.copy, { backgroundColor: theme.tint }, pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={styles.copyText}>
                {copied ? 'Скопировано ✓' : 'Скопировать текст'}
              </ThemedText>
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  title: { fontSize: 17 },
  done: { fontSize: 17 },
  content: { padding: Spacing.three, gap: Spacing.two },
  input: { fontSize: 16, lineHeight: 22, padding: Spacing.three, borderRadius: 14, minHeight: 200, textAlignVertical: 'top' },
  footer: { padding: Spacing.three, gap: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  copy: { alignItems: 'center', paddingVertical: 14, borderRadius: 14 },
  copyText: { color: '#ffffff', fontSize: 16 },
  pressed: { opacity: 0.7 },
});
