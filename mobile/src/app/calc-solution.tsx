/**
 * Калькулятор → «Решить по фото» → этот экран (2026-12-16):
 *   превью фото; «Распознано: …» (можно исправить);
 *   выражение — крупно ответ КАЛЬКУЛЯТОРА (код), «Показать решение» → шаги ИИ (режим «Любой вопрос»);
 *     итог ИИ сверяется с калькулятором; не совпал — «ИИ ошибся в шагах, верный ответ — от калькулятора»;
 *   уравнение или задача — сразу шаги ИИ с жёлтой плашкой «Решение ИИ — проверьте»;
 *   «В калькулятор» и «Поделиться»; решение сохраняется в историю с пометкой «по фото».
 * Фото только в памяти: не сохраняется ни на телефоне, ни на сервере.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { appAlert } from '@/components/app-alert';
import { MATH_PHOTO_PRIVACY } from '@/components/math-photo-sheet';
import { PressableScale } from '@/components/motion';
import { Reveal, TypingDots } from '@/components/reveal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, SYSTEM_FONT, TileColors } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useAiWaitText } from '@/hooks/use-ai-wait-text';
import { useTheme } from '@/hooks/use-theme';
import { AI_MATCHES, AI_NO_FINAL, AI_WRONG_STEPS, compareWithCalculator, parseSolution, solutionQuestion, type AnswerCheck, type ParsedSolution } from '@/calculators/ai-solution';
import { calculate, formatNumber } from '@/calculators/expression';
import { AI_SOLUTION_NOTICE } from '@/calculators/math-photo-client';
import { clearPhotoSolution, peekPhotoSolution, setCalcInput } from '@/calculators/photo-handoff';
import { useCalcHistory } from '@/calculators/use-calc-history';
import { sendChat } from '@/chat/client';
import { plainFormulas } from '@/chat/plain-formulas';
import { useServerAddress } from '@/chat/use-server-address';
import { groupLabel } from '@/profile/groups';
import { useProfile } from '@/profile/profile-context';

type Steps = { state: 'idle' } | { state: 'busy' } | { state: 'done'; solution: ParsedSolution } | { state: 'error'; message: string };

export default function CalcSolutionScreen() {
  const theme = useTheme();
  const router = useRouter();
  const address = useServerAddress();
  const { profile } = useProfile();
  const history = useCalcHistory();
  // Данные с калькулятора; очищаются, когда экран закрыт (peek + clear, как у импорта расписания).
  const [input] = useState(() => peekPhotoSolution());
  useEffect(() => () => clearPhotoSolution(), []);

  const [text, setText] = useState(input?.text ?? '');
  const [steps, setSteps] = useState<Steps>({ state: 'idle' });
  const run = useRef(0);
  const waitText = useAiWaitText(steps.state === 'busy', address.ok ? address.url : null, 'ИИ решает по шагам…');

  const isExpression = input?.type === 'expression';
  const calc = isExpression ? calculate(text) : null;
  const calcValue = calc?.ok ? calc.value : null;
  const check: AnswerCheck | null = steps.state === 'done' && calcValue !== null ? compareWithCalculator(steps.solution, calcValue) : null;

  // В историю — то, что на экране при уходе (исправленный текст тоже), с пометкой «по фото».
  const latest = useRef<{ expression: string; result: string } | null>(null);
  latest.current = isExpression
    ? calcValue !== null
      ? { expression: text.trim(), result: formatNumber(calcValue) }
      : null
    : steps.state === 'done' && steps.solution.final
      ? { expression: text.trim(), result: steps.solution.final }
      : null;
  const addToHistory = history.add;
  useEffect(
    () => () => {
      if (latest.current) addToHistory({ ...latest.current, photo: true });
    },
    [addToHistory],
  );

  async function solve(question: string) {
    if (!address.ok) {
      setSteps({ state: 'error', message: address.message });
      return;
    }
    if (question.trim() === '' || !input) return;
    const id = ++run.current;
    setSteps({ state: 'busy' });
    const r = await sendChat(address.url, {
      question: solutionQuestion(question.trim(), input.type),
      role: profile?.role ?? 'student',
      group: profile ? groupLabel(profile.groupId) : 'не указана',
      history: [],
      mode: 'general',
    });
    if (id !== run.current) return;
    if (!r.ok) {
      haptic.error();
      setSteps({ state: 'error', message: r.message });
      return;
    }
    const solution = parseSolution(plainFormulas(r.answer));
    setSteps({ state: 'done', solution });
  }

  // Уравнение или задача — решение ИИ сразу.
  useEffect(() => {
    if (input && input.type !== 'expression') solve(input.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Сверка: ИИ ошибся — предупреждающая вибрация.
  useEffect(() => {
    if (check === 'mismatch') haptic.warning();
  }, [check]);

  function onEdit(next: string) {
    setText(next);
    run.current++;
    setSteps({ state: 'idle' });
  }

  function toCalculator() {
    if (calcValue === null) return;
    haptic.light();
    setCalcInput(text.trim());
    router.back();
  }

  async function share() {
    const lines = [`Распознано: ${text.trim()}`];
    if (calcValue !== null) lines.push(`Ответ (калькулятор): ${formatNumber(calcValue)}`);
    if (steps.state === 'done') {
      lines.push('', 'Решение ИИ:', ...steps.solution.steps.map((s, i) => `${i + 1}. ${s}`));
      if (steps.solution.final) lines.push(`Ответ ИИ: ${steps.solution.final}`);
      if (check === 'mismatch') lines.push(AI_WRONG_STEPS);
      if (!isExpression) lines.push(AI_SOLUTION_NOTICE);
    }
    lines.push('', 'StructCheck — калькулятор');
    const message = lines.join('\n');
    try {
      await Share.share({ message });
    } catch {
      // В браузере без «Поделиться» — копируем текст.
      await Clipboard.setStringAsync(message).catch(() => {});
      appAlert('Скопировано', 'Решение скопировано — вставьте его в сообщение.');
    }
  }

  if (!input) {
    return (
      <ThemedView type="background" style={[styles.container, styles.center]}>
        <Stack.Screen options={{ title: 'Решение по фото' }} />
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          Фото нет — откройте калькулятор и нажмите «Решить по фото».
        </ThemedText>
        <PrimaryButton label="К калькулятору" icon="calculator" onPress={() => router.replace('/calculator')} />
      </ThemedView>
    );
  }

  const label = isExpression ? 'Распознано' : input.type === 'equation' ? 'Распознано уравнение' : 'Распознана задача';

  return (
    <ThemedView type="background" style={styles.container}>
      <Stack.Screen options={{ title: 'Решение по фото' }} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
          <View style={[styles.preview, { backgroundColor: theme.backgroundElement }]}>
            <Image source={{ uri: input.uri }} style={styles.previewImage} resizeMode="contain" accessibilityLabel="Фото, которое распознавал ИИ" />
          </View>

          <View style={styles.group}>
            <ThemedText type="small" themeColor="textSecondary">
              {label} — можно исправить:
            </ThemedText>
            <TextInput
              value={text}
              onChangeText={onEdit}
              multiline
              maxLength={200}
              style={[styles.field, { color: theme.text, backgroundColor: theme.backgroundElement }]}
              accessibilityLabel={label}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>

          {isExpression && (
            <View style={[styles.answerCard, { backgroundColor: theme.backgroundElement }]} accessibilityLabel={calcValue !== null ? `Ответ калькулятора: ${formatNumber(calcValue)}` : undefined}>
              <ThemedText type="small" themeColor="textSecondary">
                Ответ — считает калькулятор
              </ThemedText>
              {calc?.ok ? (
                <Text style={[styles.answer, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} selectable>
                  = {formatNumber(calc.value)}
                </Text>
              ) : (
                <Text style={[styles.answerError, { color: theme.danger }]}>{calc && !calc.ok ? calc.error : ''} — проверьте знаки и скобки.</Text>
              )}
            </View>
          )}

          {!isExpression && <Notice icon="warning" text={AI_SOLUTION_NOTICE} tone="warning" />}

          {steps.state === 'idle' && (
            <PrimaryButton
              label={isExpression ? 'Показать решение' : 'Решить заново'}
              icon="list"
              color={TileColors.purple}
              disabled={text.trim() === '' || (isExpression && calcValue === null)}
              onPress={() => solve(text)}
            />
          )}

          {steps.state === 'busy' && (
            <View style={[styles.solving, { backgroundColor: theme.backgroundElement }]}>
              <TypingDots color={TileColors.purple} />
              <ThemedText type="small" themeColor="textSecondary">
                {waitText}
              </ThemedText>
            </View>
          )}

          {steps.state === 'error' && (
            <>
              <Notice icon="alert-circle" text={steps.message} tone="danger" />
              <PrimaryButton label="Попробовать ещё раз" icon="refresh" color={TileColors.purple} onPress={() => solve(text)} />
            </>
          )}

          {steps.state === 'done' && (
            <>
              {isExpression && check && <CheckNotice check={check} />}
              <View style={[styles.stepsCard, { backgroundColor: theme.backgroundElement }]}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.stepsTitle}>
                  Решение ИИ по шагам
                </ThemedText>
                {steps.solution.steps.map((s, i) => (
                  <Reveal key={i} delay={Math.min(i, 10) * 40} dy={6}>
                    <View style={[styles.step, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
                      <View style={[styles.stepNum, { backgroundColor: TileColors.purple }]}>
                        <Text style={styles.stepNumText}>{i + 1}</Text>
                      </View>
                      <ThemedText style={styles.stepText} selectable>
                        {s}
                      </ThemedText>
                    </View>
                  </Reveal>
                ))}
                {steps.solution.final && (
                  <View style={[styles.final, { borderTopColor: theme.border }]}>
                    <ThemedText type="small" themeColor="textSecondary">
                      Ответ ИИ
                    </ThemedText>
                    <Text
                      style={[styles.finalText, { color: check === 'mismatch' ? theme.danger : theme.text }, check === 'mismatch' && styles.strike]}
                      selectable>
                      {steps.solution.final}
                    </Text>
                  </View>
                )}
              </View>
            </>
          )}

          <View style={styles.actions}>
            {isExpression && (
              <PrimaryButton label="В калькулятор" icon="calculator" onPress={toCalculator} disabled={calcValue === null} flex />
            )}
            <SecondaryButton label="Поделиться" icon="share-outline" onPress={share} disabled={text.trim() === ''} />
          </View>

          <ThemedText type="small" themeColor="textSecondary" style={styles.privacy}>
            Сохранится в историю калькулятора с пометкой «по фото». {MATH_PHOTO_PRIVACY}.
          </ThemedText>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

function CheckNotice({ check }: { check: AnswerCheck }) {
  const theme = useTheme();
  if (check === 'match') {
    return (
      <View style={[styles.notice, { backgroundColor: theme.successSoft }]}>
        <Ionicons name="checkmark-circle" size={18} color={theme.success} />
        <ThemedText type="smallBold" style={[styles.flex, { color: theme.success }]}>
          {AI_MATCHES}
        </ThemedText>
      </View>
    );
  }
  return <Notice icon="warning" text={check === 'mismatch' ? AI_WRONG_STEPS : AI_NO_FINAL} tone={check === 'mismatch' ? 'danger' : 'warning'} />;
}

function Notice({ icon, text, tone }: { icon: keyof typeof Ionicons.glyphMap; text: string; tone: 'danger' | 'warning' }) {
  const theme = useTheme();
  const bg = tone === 'warning' ? theme.warningSoft : theme.dangerSoft;
  const fg = tone === 'warning' ? theme.warningText : theme.danger;
  return (
    <View style={[styles.notice, { backgroundColor: bg }]} accessibilityRole="alert">
      <Ionicons name={icon} size={18} color={fg} />
      <ThemedText type="smallBold" style={[styles.flex, { color: fg }]}>
        {text}
      </ThemedText>
    </View>
  );
}

function PrimaryButton({
  label,
  icon,
  onPress,
  disabled,
  color,
  flex,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  flex?: boolean;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.primary, flex && styles.flex, { backgroundColor: color ?? theme.primary }]}>
      <Ionicons name={icon} size={18} color="#FFFFFF" />
      <Text style={styles.primaryText}>{label}</Text>
    </PressableScale>
  );
}

function SecondaryButton({ label, icon, onPress, disabled }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.primary, styles.flex, { backgroundColor: theme.backgroundElement }]}>
      <Ionicons name={icon} size={18} color={theme.tint} />
      <Text style={[styles.primaryText, { color: theme.tint }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  centerText: { textAlign: 'center' },
  content: { padding: 16, paddingBottom: 40, gap: Spacing.three, width: '100%', maxWidth: 640, alignSelf: 'center' },
  preview: { height: 140, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  previewImage: { width: '100%', height: '100%' },
  group: { gap: 6 },
  field: { fontSize: 20, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, minHeight: 52, fontFamily: SYSTEM_FONT },
  answerCard: { borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'flex-end' },
  answer: { fontSize: 52, lineHeight: 62, fontWeight: '300', fontVariant: ['tabular-nums'], fontFamily: SYSTEM_FONT },
  answerError: { fontSize: 17, fontWeight: '600', paddingVertical: 6, alignSelf: 'stretch' },
  solving: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12 },
  stepsCard: { borderRadius: 14, paddingVertical: 6 },
  stepsTitle: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 10 },
  stepNum: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepNumText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  stepText: { flex: 1 },
  final: { borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: 16, paddingTop: 10, paddingBottom: 8, gap: 2 },
  finalText: { fontSize: 24, fontWeight: '600', fontFamily: SYSTEM_FONT },
  strike: { textDecorationLine: 'line-through' },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 12 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10 },
  primary: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  privacy: { textAlign: 'center' },
});
