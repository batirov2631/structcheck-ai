import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { GlassSurface } from '@/components/glass-surface';
import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useKeyboardShown } from '@/hooks/use-keyboard-shown';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useTheme } from '@/hooks/use-theme';
import { historyForRequest, secondsUntilNextSend, sendChat } from '@/chat/client';
import { groupLabel } from '@/profile/groups';
import { useProfile } from '@/profile/profile-context';
import { suggestionsFor } from '@/chat/suggestions';
import { useServerAddress } from '@/chat/use-server-address';

const MAX_QUESTION = 1000;

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
}

/**
 * ИИ-чат по нормам. Вопрос уходит на локальный сервер на ноутбуке, тот — в Gemini.
 * История живёт, пока открыто приложение (на телефон не сохраняется).
 */
export default function ChatScreen() {
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const { profile } = useProfile();
  const address = useServerAddress();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const tabBarHeight = useTabBarHeight();
  const keyboardShown = useKeyboardShown();

  if (profile === null) return null;
  const hasServer = address.ok;

  function add(role: Message['role'], body: string) {
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role, text: body }]);
  }

  /** Отправить вопрос из поля ввода или готовый пример (preset). */
  async function send(preset?: string) {
    const question = (preset ?? text).trim();
    if (question === '' || isThinking || profile === null || !address.ok) return;

    const wait = secondsUntilNextSend(lastSentAt, Date.now());
    if (wait > 0) {
      setHint(`Подождите ${wait} с перед следующим вопросом.`);
      return;
    }
    setHint(null);

    const history = historyForRequest(messages);
    add('user', question);
    if (preset === undefined) setText('');
    setIsThinking(true);
    setLastSentAt(Date.now());

    const result = await sendChat(address.url, {
      question,
      role: profile.role,
      group: groupLabel(profile.groupId),
      history,
    });
    setIsThinking(false);
    if (result.ok) add('assistant', result.answer);
    else add('error', result.message);
  }

  const canSend = hasServer && text.trim() !== '' && !isThinking;

  return (
    <ThemedView style={styles.container}>
      {/* Экран начинается под прозрачной шапкой (с самого верха), поэтому смещение клавиатуры — 0. */}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentInsetAdjustmentBehavior="never"
          scrollIndicatorInsets={{ top: headerHeight }}
          contentContainerStyle={[styles.list, { paddingTop: headerHeight + Spacing.three }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
          {/* Компактное предупреждение в 1–2 строки. */}
          <View style={[styles.banner, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="information-circle-outline" size={16} color={theme.tint} />
            <ThemedText type="small" themeColor="textSecondary" style={styles.bannerText} numberOfLines={2}>
              Ответ предварительный — сверяйте с нормами. Не пишите личные данные.
            </ThemedText>
          </View>

          {!address.ok && (
            <ThemedView type="backgroundElement" style={styles.setup}>
              <ThemedText type="smallBold">
                {address.reason === 'tunnel' ? 'Автоадрес не работает с --tunnel' : 'Адрес сервера ИИ не найден'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {address.message}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Настройки сервера — в Профиле, раздел «Для разработчика» внизу.
              </ThemedText>
              <PressableScale
                accessibilityRole="button"
                onPress={() => router.navigate('/profile')}
                style={[styles.setupButton, { backgroundColor: theme.primary }]}>
                <ThemedText type="smallBold" style={styles.white}>
                  Открыть Профиль
                </ThemedText>
              </PressableScale>
            </ThemedView>
          )}

          {/* Примеры вопросов под группу: нажатие сразу отправляет вопрос. */}
          {hasServer && messages.length === 0 && (
            <View style={styles.suggestions}>
              <ThemedText type="small" themeColor="textSecondary">
                Спросите о строительных нормах РК, например:
              </ThemedText>
              {suggestionsFor(profile.groupId).map((q, i) => (
                <FadeInItem key={q} index={i}>
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityHint="Отправить этот вопрос"
                    disabled={isThinking}
                    onPress={() => send(q)}
                    style={[styles.suggestion, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
                    <Ionicons name="sparkles-outline" size={16} color={theme.tint} />
                    <ThemedText type="small" style={styles.flex}>
                      {q}
                    </ThemedText>
                  </PressableScale>
                </FadeInItem>
              ))}
            </View>
          )}

          {messages.length > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setMessages([])}
              hitSlop={8}
              style={styles.clear}>
              <ThemedText type="small" style={{ color: theme.tint }}>
                Очистить переписку
              </ThemedText>
            </Pressable>
          )}

          {messages.map((m) => (
            <FadeInItem key={m.id}><Bubble message={m} /></FadeInItem>
          ))}

          {isThinking && (
            <View style={[styles.bubble, styles.left, { backgroundColor: theme.backgroundElement }]}>
              <View style={styles.thinking}>
                <ActivityIndicator size="small" color={theme.textSecondary} />
                <ThemedText type="small" themeColor="textSecondary">
                  думает…
                </ThemedText>
              </View>
            </View>
          )}
        </ScrollView>

        {hint && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
            {hint}
          </ThemedText>
        )}
        {/* Поле ввода на стекле: без клавиатуры — над нижней панелью, с клавиатурой — над ней. */}
        <GlassSurface
          style={[
            styles.inputBar,
            { borderTopColor: theme.border, paddingBottom: (keyboardShown ? 0 : tabBarHeight) + Spacing.two },
          ]}>
          <TextInput
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            value={text}
            onChangeText={setText}
            placeholder={hasServer ? 'Вопрос о нормах…' : 'Сначала укажите сервер в Профиле'}
            placeholderTextColor={theme.textSecondary}
            editable={hasServer}
            multiline
            maxLength={MAX_QUESTION}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Отправить"
            disabled={!canSend}
            onPress={() => send()}
            hitSlop={6}>
            <Ionicons
              name="arrow-up-circle"
              size={38}
              color={canSend ? theme.primary : theme.backgroundSelected}
            />
          </Pressable>
        </GlassSurface>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

function Bubble({ message }: { message: Message }) {
  const theme = useTheme();
  if (message.role === 'user') {
    return (
      <View style={[styles.bubble, styles.right, { backgroundColor: theme.primary }]}>
        <ThemedText style={styles.white} selectable>
          {message.text}
        </ThemedText>
      </View>
    );
  }
  if (message.role === 'error') {
    return (
      <View style={[styles.bubble, styles.left, styles.errorBubble, { borderColor: theme.danger }]}>
        <ThemedText type="smallBold" style={{ color: theme.danger }}>
          Не получилось
        </ThemedText>
        <ThemedText type="small">{message.text}</ThemedText>
      </View>
    );
  }
  return (
    <View style={[styles.bubble, styles.left, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText selectable>{message.text}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  list: { padding: Spacing.three, gap: Spacing.two },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
    alignSelf: 'center',
  },
  bannerText: { flexShrink: 1, fontSize: 13, lineHeight: 17 },
  suggestions: { gap: Spacing.two, marginTop: Spacing.two },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 2,
    paddingHorizontal: Spacing.three,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  setup: { padding: Spacing.three, borderRadius: 12, gap: Spacing.two },
  setupButton: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
  },
  center: { textAlign: 'center', marginTop: Spacing.three },
  clear: { alignSelf: 'center', padding: Spacing.one },
  bubble: { maxWidth: '85%', paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: 16 },
  left: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  right: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  errorBubble: { borderWidth: 1, gap: 2 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  white: { color: '#ffffff' },
  hint: { textAlign: 'center', paddingHorizontal: Spacing.three },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    padding: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    fontSize: 16,
    maxHeight: 120,
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    borderRadius: 18,
  },
  pressed: { opacity: 0.6 },
});
