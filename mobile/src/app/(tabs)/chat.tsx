import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { GlassSurface } from '@/components/glass-surface';
import { PressableScale } from '@/components/motion';
import { Reveal, TypingDots } from '@/components/reveal';
import { ListRow, ListSection } from '@/components/ios-list';
import { TabTitle } from '@/components/large-title-screen';
import { ProfileButton } from '@/components/profile-button';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { HeroColors, Radius, Spacing, SYSTEM_FONT, TileColors } from '@/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardShown } from '@/hooks/use-keyboard-shown';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useTheme } from '@/hooks/use-theme';
import {
  GENERAL_NOTICE,
  GENERAL_UNSUPPORTED_MESSAGE,
  generalModeUnsupported,
  historyForRequest,
  secondsUntilNextSend,
  sendChat,
  type ChatMode,
  type ChatSource,
} from '@/chat/client';
import { SourceChips, SourceSheet } from '@/components/source-sheet';
import { groupLabel } from '@/profile/groups';
import { useProfile } from '@/profile/profile-context';
import { GENERAL_MODE_SUGGESTIONS, suggestionsFor } from '@/chat/suggestions';
import { detachCalc, useAttachedCalc } from '@/chat/attached-calc';
import { useServerAddress } from '@/chat/use-server-address';
import { useAiWaitText } from '@/hooks/use-ai-wait-text';
import { plainFormulas } from '@/chat/plain-formulas';

const MAX_QUESTION = 1000;

const MODES = [
  { value: 'norms', label: 'По нормам' },
  { value: 'general', label: 'Любой вопрос' },
] as const;

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  /** В каком режиме задан вопрос / получен ответ. */
  mode: ChatMode;
  /** Найденные фрагменты норм, по которым ИИ ответил. */
  sources?: ChatSource[];
  /** «По нормам»: во фрагментах ответа нет — под ответом кнопка «Спросить в режиме „Любой вопрос“». */
  notFound?: boolean;
  /** Вопрос, на который это ответ (для той кнопки). */
  question?: string;
}

/**
 * ИИ-чат: «По нормам» (ответ только по найденным пунктам норм) или «Любой вопрос» (общий ответ ИИ).
 * Вопрос уходит на сервер, тот — в Gemini. Режим не запоминается: при открытии — «По нормам».
 * История живёт, пока открыто приложение (на телефон не сохраняется).
 */
export default function ChatScreen() {
  const theme = useTheme();
  const { profile } = useProfile();
  const address = useServerAddress();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [mode, setMode] = useState<ChatMode>('norms');
  const waitText = useAiWaitText(
    isThinking,
    address.ok ? address.url : null,
    mode === 'norms' ? 'ИИ ищет пункты норм…' : 'ИИ думает над ответом…',
  );
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [openSource, setOpenSource] = useState<ChatSource | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Прокрутка к НАЧАЛУ нового сообщения (а не в самый низ): иначе вопрос и начало длинного ответа уезжают под шапку.
  const scrollTarget = useRef<{ id: string; y: number | null } | null>(null);
  const nextId = useRef(0);
  const contentHeight = useRef(0);
  const viewportHeight = useRef(0);
  const tabBarHeight = useTabBarHeight();
  const keyboardShown = useKeyboardShown();
  const attached = useAttachedCalc();
  const insets = useSafeAreaInsets();

  // «Задать вопрос по этому расчёту» — всегда по нормам: переключатель сам встаёт на «По нормам».
  useEffect(() => {
    if (attached) setMode('norms');
  }, [attached]);

  if (profile === null) return null;
  const hasServer = address.ok;

  function add(message: Omit<Message, 'id'>) {
    const id = `${Date.now()}-${nextId.current++}`;
    scrollTarget.current = { id, y: null };
    setMessages((m) => [...m, { id, ...message }]);
  }

  /** Подвести начало нового сообщения к верху ленты (с небольшим отступом); дальше конца ленты не листаем. */
  function scrollToTarget() {
    const t = scrollTarget.current;
    if (t === null || t.y === null) return;
    const max = Math.max(0, contentHeight.current - viewportHeight.current);
    scrollRef.current?.scrollTo({ y: Math.min(Math.max(0, t.y - Spacing.two), max), animated: true });
  }

  function onMessageLayout(id: string, y: number) {
    const t = scrollTarget.current;
    if (t === null || t.id !== id) return;
    t.y = y;
    scrollToTarget();
    // Высота ленты может обновиться чуть позже — ещё одна попытка в onContentSizeChange, потом цель снимаем.
    setTimeout(() => {
      if (scrollTarget.current === t) scrollTarget.current = null;
    }, 800);
  }

  /** Отправить вопрос из поля ввода или готовый пример (preset); askMode — режим, если не текущий. */
  async function send(preset?: string, askMode: ChatMode = mode) {
    const question = (preset ?? text).trim();
    if (question === '' || isThinking || profile === null || !address.ok) return;

    const wait = secondsUntilNextSend(lastSentAt, Date.now());
    if (wait > 0) {
      setHint(`Подождите ${wait} с перед следующим вопросом.`);
      return;
    }
    setHint(null);

    const history = historyForRequest(messages, 6, askMode);
    add({ role: 'user', text: question, mode: askMode });
    if (preset === undefined) setText('');
    setIsThinking(true);
    setLastSentAt(Date.now());

    const result = await sendChat(address.url, {
      question,
      role: profile.role,
      group: groupLabel(profile.groupId),
      history,
      mode: askMode,
      // Прикреплённый расчёт — только «По нормам».
      ...(attached && askMode === 'norms' ? { calcContext: attached.context } : {}),
    });
    setIsThinking(false);
    if (generalModeUnsupported(result, askMode)) add({ role: 'error', text: GENERAL_UNSUPPORTED_MESSAGE, mode: askMode });
    else if (result.ok) {
      add({
        role: 'assistant',
        text: result.answer,
        mode: askMode,
        sources: result.sources,
        notFound: askMode === 'norms' && result.notFound === true,
        question,
      });
    } else add({ role: 'error', text: result.message, mode: askMode });
  }

  /** Кнопка под отказом «По нормам»: переключить режим и задать тот же вопрос. */
  function askGeneral(question: string) {
    setMode('general');
    send(question, 'general');
  }

  const canSend = hasServer && text.trim() !== '' && !isThinking;

  return (
    <ThemedView style={styles.container}>
      {/* Экран начинается под прозрачной шапкой (с самого верха), поэтому смещение клавиатуры — 0. */}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}>
        {/* Шапка в стиле iOS: крупный заголовок, очистка переписки и аватарка профиля. */}
        <View style={[styles.header, { paddingTop: insets.top + Spacing.two, borderBottomColor: theme.separator }]}>
          <View style={styles.flex}>
            <TabTitle tab="chat" title="ИИ" />
          </View>
          {(messages.length > 0 || attached) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Очистить переписку"
              hitSlop={10}
              onPress={() => {
                setMessages([]);
                detachCalc();
              }}>
              <Ionicons name="trash-outline" size={22} color={theme.chatText} />
            </Pressable>
          )}
          <ProfileButton />
        </View>
        {/* Режим ответа: «По нормам» (по умолчанию) | «Любой вопрос». Выбор не запоминается. */}
        <View style={[styles.modeBar, { borderBottomColor: theme.separator }]}>
          <SegmentedControl options={MODES} value={mode} onChange={setMode} accessibilityLabel="Режим ИИ" />
          <ThemedText type="small" themeColor="textSecondary" style={styles.modeCaption}>
            По нормам — со ссылками на пункты. Любой вопрос — общий ответ ИИ
          </ThemedText>
        </View>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.list, { paddingTop: Spacing.three }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onLayout={(e) => {
            viewportHeight.current = e.nativeEvent.layout.height;
          }}
          onContentSizeChange={(_w, h) => {
            contentHeight.current = h;
            scrollToTarget();
          }}>
          {/* Компактное предупреждение в 1–2 строки. */}
          <View style={[styles.banner, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="information-circle" size={16} color={theme.chat} />
            <ThemedText type="small" themeColor="textSecondary" style={styles.bannerText} numberOfLines={2}>
              {mode === 'norms'
                ? 'ИИ отвечает только по найденным пунктам норм и называет их. Не пишите личные данные.'
                : 'Общий ответ ИИ на любую тему, без ссылок на нормы. Не пишите личные данные.'}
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
                onPress={() => router.push('/profile')}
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
              <ListSection header="Спросите, например" description="Нажмите — вопрос сразу уйдёт ИИ" tint={TileColors.purple}>
                {(mode === 'norms' ? suggestionsFor(profile.groupId) : GENERAL_MODE_SUGGESTIONS).map((q) => (
                  <ListRow key={q} icon="chatbubble-ellipses" title={q} onPress={isThinking ? undefined : () => send(q)} chevron={false} />
                ))}
              </ListSection>
              <ListSection header="Ещё с ИИ" description="ИИ читает фото и ищет нормы, считает — код" footer="Сфотографируйте эскиз или условие задачи в форме балки — ИИ заполнит поля, расчёт делает код.">
                <ListRow key="photo" icon="camera" color={TileColors.orange} title="Данные балки с фото" onPress={() => router.push('/steel-beam')} />
                <ListRow key="norms" icon="book" color={TileColors.green} title="Каталог норм и ГОСТов" onPress={() => router.navigate('/norms')} />
              </ListSection>
            </View>
          )}

          {messages.map((m) => (
            <View key={m.id} onLayout={(e) => onMessageLayout(m.id, e.nativeEvent.layout.y)}>
              {/* Вопрос и ответ появляются плавно: проявление и сдвиг снизу. */}
              <Reveal dy={12} duration={260}>
                <Bubble message={m} onOpenSource={setOpenSource} onAskGeneral={isThinking ? undefined : askGeneral} />
              </Reveal>
            </View>
          ))}

          {isThinking && (
            <View style={[styles.bubble, styles.left, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
              <View style={styles.thinking}>
                <TypingDots color={theme.chat} />
                <ThemedText type="small" themeColor="textSecondary" style={styles.thinkingText}>
                  {waitText}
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
        {/* Прикреплённый расчёт: его сводка уходит вместе с каждым вопросом; крестик — отвязать. */}
        {attached && mode === 'norms' && (
          <View style={[styles.attached, { backgroundColor: theme.chatSoft }]}>
            <Ionicons name="attach" size={16} color={theme.chatText} />
            <ThemedText type="smallBold" style={[styles.flex, { color: theme.chatText }]} numberOfLines={1}>
              Расчёт: {attached.label}
            </ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="Отвязать расчёт" hitSlop={10} onPress={detachCalc}>
              <Ionicons name="close-circle" size={20} color={theme.chatText} />
            </Pressable>
          </View>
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
            placeholder={!hasServer ? 'Сначала укажите сервер в Профиле' : mode === 'norms' ? 'Вопрос о нормах…' : 'Любой вопрос…'}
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
              color={canSend ? HeroColors.purple : theme.backgroundSelected}
            />
          </Pressable>
        </GlassSurface>
      </KeyboardAvoidingView>
      <SourceSheet source={openSource} onClose={() => setOpenSource(null)} />
    </ThemedView>
  );
}

function Bubble({
  message,
  onOpenSource,
  onAskGeneral,
}: {
  message: Message;
  onOpenSource: (s: ChatSource) => void;
  onAskGeneral?: (question: string) => void;
}) {
  const theme = useTheme();
  if (message.role === 'user') {
    return (
      <View style={[styles.bubble, styles.right, { backgroundColor: HeroColors.purple, borderColor: HeroColors.purple }]}>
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
  const general = message.mode === 'general';
  return (
    <View style={styles.answer}>
      <View style={[styles.bubble, styles.answerBubble, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <View style={styles.aiLabel}>
          <Ionicons name="sparkles" size={12} color={theme.chatText} />
          <ThemedText type="smallBold" style={[styles.aiLabelText, { color: theme.chatText }]}>
            {general ? 'ИИ · любой вопрос' : 'ИИ · по нормам'}
          </ThemedText>
        </View>
        {general && (
          <View style={[styles.generalNotice, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="warning" size={14} color={theme.warningText} />
            <ThemedText type="small" style={[styles.generalNoticeText, { color: theme.warningText }]}>
              {GENERAL_NOTICE}
            </ThemedText>
          </View>
        )}
        <ThemedText selectable>{plainFormulas(message.text)}</ThemedText>
        <SourceChips sources={message.sources ?? []} onOpen={onOpenSource} />
      </View>
      {message.notFound && message.question && (
        <PressableScale
          accessibilityRole="button"
          accessibilityHint="Переключить режим и задать тот же вопрос"
          disabled={!onAskGeneral}
          onPress={() => onAskGeneral?.(message.question!)}
          style={[styles.askGeneral, { backgroundColor: theme.chatSoft }, !onAskGeneral && styles.pressed]}>
          <Ionicons name="chatbubbles" size={16} color={theme.chatText} />
          <ThemedText type="smallBold" style={{ color: theme.chatText }}>
            Спросить в режиме «Любой вопрос»
          </ThemedText>
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  white: { color: '#FFFFFF' },
  dim: { opacity: 0.85 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: 20,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  aiMark: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  aiLabel: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  aiLabelText: { fontSize: 12, lineHeight: 16 },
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
  suggestions: { gap: Spacing.four, marginTop: Spacing.two },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 2,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  setup: { padding: Spacing.three, borderRadius: 14, gap: Spacing.two },
  setupButton: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
  },
  center: { textAlign: 'center', marginTop: Spacing.three },
  clear: { alignSelf: 'center', padding: Spacing.one },
  bubble: { maxWidth: '85%', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  left: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  right: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  errorBubble: { borderWidth: 1, gap: 2 },
  answer: { alignSelf: 'flex-start', maxWidth: '85%', gap: Spacing.two },
  answerBubble: { maxWidth: '100%', borderBottomLeftRadius: 4 },
  generalNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginVertical: 4,
  },
  generalNoticeText: { flexShrink: 1, fontSize: 13, lineHeight: 17, fontWeight: '600' },
  askGeneral: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
  },
  modeBar: {
    gap: Spacing.one + 2,
    paddingHorizontal: 20,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modeCaption: { fontSize: 13, lineHeight: 17, textAlign: 'center' },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  thinkingText: { flexShrink: 1 },
  hint: { textAlign: 'center', paddingHorizontal: Spacing.three },
  attached: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
  },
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
    fontFamily: SYSTEM_FONT,
  },
  pressed: { opacity: 0.6 },
});
