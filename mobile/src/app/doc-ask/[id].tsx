/**
 * «Спросить ИИ про этот документ»: чат с поиском только по одному документу.
 * Ответ — по найденным фрагментам, со ссылкой на пункт; плашка пункта открывает текст фрагмента.
 * История живёт, пока открыт экран.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface } from '@/components/glass-surface';
import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { askDocument, type AskSource } from '@/norms/ai-client';
import { CATALOG, findDocument } from '@/norms/catalog';
import { useIndexedDocs } from '@/norms/use-indexed-docs';

const MAX_QUESTION = 500;
const EXAMPLES = ['О чём этот документ и когда он нужен?', 'Какие главные требования в этом документе?'];

type Message =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'assistant'; text: string; note: string; sources: AskSource[] }
  | { id: string; role: 'error'; text: string };

export default function DocAskScreen() {
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const doc = id ? findDocument(CATALOG, id) : undefined;
  const { serverUrl } = useIndexedDocs();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [source, setSource] = useState<AskSource | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  if (!doc) {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.list}>
          <ThemedText>Документ не найден.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }
  const docId = doc.id;

  async function send(preset?: string) {
    const question = (preset ?? text).trim();
    if (!question || thinking || !serverUrl) return;
    const history = messages
      .filter((m): m is Extract<Message, { role: 'user' | 'assistant' }> => m.role !== 'error')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));
    setMessages((m) => [...m, { id: `${Date.now()}u`, role: 'user', text: question }]);
    if (preset === undefined) setText('');
    setThinking(true);
    const r = await askDocument(serverUrl, { docId, question, history });
    setThinking(false);
    setMessages((m) => [
      ...m,
      r.ok
        ? { id: `${Date.now()}a`, role: 'assistant', text: r.answer, note: r.note, sources: r.sources }
        : { id: `${Date.now()}e`, role: 'error', text: r.message },
    ]);
  }

  const canSend = Boolean(serverUrl) && text.trim() !== '' && !thinking;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Спросить ИИ' }} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.list, { paddingTop: headerHeight + Spacing.three }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
          <ThemedText type="smallBold">{doc.number}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {doc.title}
          </ThemedText>
          <View style={[styles.banner, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="information-circle-outline" size={16} color={theme.tint} />
            <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
              ИИ ищет ответ только в этом документе и называет пункт. Сверяйтесь с оригиналом. Не пишите личные данные.
            </ThemedText>
          </View>

          {!serverUrl && (
            <ThemedText type="small" style={{ color: theme.danger }}>
              Адрес сервера ИИ не найден — проверьте Профиль → «Для разработчика».
            </ThemedText>
          )}

          {serverUrl && messages.length === 0 && (
            <View style={styles.examples}>
              {EXAMPLES.map((q, i) => (
                <FadeInItem key={q} index={i}>
                  <PressableScale
                    accessibilityRole="button"
                    onPress={() => send(q)}
                    style={[styles.example, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                    <Ionicons name="sparkles-outline" size={16} color={theme.tint} />
                    <ThemedText type="small" style={styles.flex}>
                      {q}
                    </ThemedText>
                  </PressableScale>
                </FadeInItem>
              ))}
            </View>
          )}

          {messages.map((m) => (
            <FadeInItem key={m.id}>
              {m.role === 'user' ? (
                <View style={[styles.bubble, styles.right, { backgroundColor: theme.primary }]}>
                  <ThemedText style={styles.white} selectable>
                    {m.text}
                  </ThemedText>
                </View>
              ) : m.role === 'error' ? (
                <View style={[styles.bubble, styles.left, styles.errorBubble, { borderColor: theme.danger }]}>
                  <ThemedText type="smallBold" style={{ color: theme.danger }}>
                    Не получилось
                  </ThemedText>
                  <ThemedText type="small">{m.text}</ThemedText>
                </View>
              ) : (
                <View style={[styles.bubble, styles.left, { backgroundColor: theme.backgroundElement }]}>
                  <ThemedText selectable>{m.text}</ThemedText>
                  {m.sources.length > 0 && (
                    <View style={styles.sources}>
                      {m.sources.map((s) => (
                        <Pressable
                          key={s.label + s.text.length}
                          accessibilityRole="button"
                          accessibilityHint="Показать текст пункта"
                          onPress={() => setSource(s)}
                          style={[styles.chip, { borderColor: theme.tint }]}>
                          <ThemedText type="small" style={{ color: theme.tint }}>
                            {s.label}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  )}
                  <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
                    {m.note}
                  </ThemedText>
                </View>
              )}
            </FadeInItem>
          ))}

          {thinking && (
            <View style={[styles.bubble, styles.left, styles.thinking, { backgroundColor: theme.backgroundElement }]}>
              <ActivityIndicator size="small" color={theme.textSecondary} />
              <ThemedText type="small" themeColor="textSecondary">
                ищу в документе…
              </ThemedText>
            </View>
          )}
        </ScrollView>

        <GlassSurface style={[styles.inputBar, { borderTopColor: theme.border, paddingBottom: insets.bottom + Spacing.two }]}>
          <TextInput
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            value={text}
            onChangeText={setText}
            placeholder="Вопрос по этому документу…"
            placeholderTextColor={theme.textSecondary}
            editable={Boolean(serverUrl)}
            multiline
            maxLength={MAX_QUESTION}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Отправить" disabled={!canSend} onPress={() => send()} hitSlop={6}>
            <Ionicons name="arrow-up-circle" size={38} color={canSend ? theme.primary : theme.backgroundSelected} />
          </Pressable>
        </GlassSurface>
      </KeyboardAvoidingView>

      <Modal visible={source !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSource(null)}>
        <ThemedView style={styles.flex}>
          <SafeAreaView style={styles.flex} edges={['bottom']}>
            <View style={styles.sheetBar}>
              <ThemedText type="smallBold" style={styles.sheetTitle}>
                {doc.number}, {source?.label}
                {source?.page ? `, стр. ${source.page} PDF` : ''}
              </ThemedText>
              <Pressable accessibilityRole="button" onPress={() => setSource(null)} hitSlop={10}>
                <ThemedText type="smallBold" style={{ color: theme.tint }}>
                  Готово
                </ThemedText>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.sheetContent}>
              <ThemedText type="small" themeColor="textSecondary">
                Текст фрагмента, извлечённый из файла документа. Формулы и таблицы могли распознаться неточно —
                смотрите оригинал.
              </ThemedText>
              <ThemedText selectable>{source?.text}</ThemedText>
            </ScrollView>
          </SafeAreaView>
        </ThemedView>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  list: { padding: Spacing.three, gap: Spacing.two },
  banner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderRadius: 12 },
  examples: { gap: Spacing.two, marginTop: Spacing.two },
  example: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 2,
    paddingHorizontal: Spacing.three,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubble: { maxWidth: '88%', paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: 16, gap: Spacing.one },
  left: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  right: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  errorBubble: { borderWidth: 1 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  white: { color: '#ffffff' },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one, marginTop: Spacing.one },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.two, paddingVertical: 2 },
  note: { fontSize: 12, lineHeight: 16, marginTop: Spacing.one },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two, padding: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, fontSize: 16, maxHeight: 120, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three, borderRadius: 18 },
  sheetBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, padding: Spacing.three },
  sheetTitle: { flex: 1, fontSize: 16 },
  sheetContent: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
});
