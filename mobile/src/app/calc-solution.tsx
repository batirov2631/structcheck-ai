/**
 * Калькулятор → «Решить по фото» → этот экран (2026-12-16, решение автора: ИИ решает ВСЕ примеры):
 *   превью фото; «Распознано: …» (можно исправить и перерешать);
 *   сразу пошаговое решение ИИ (/api/math-solve, строгий JSON) для любого типа;
 *   крупный ответ и значок проверки КОДОМ (verify-solution.ts):
 *     числовое выражение — пересчёт калькулятором («✓ Проверено калькулятором» / «ИИ ошибся, верный ответ: …»);
 *     уравнение с одной переменной — подстановка корней («✓ Проверено подстановкой» / «Ответ не проходит проверку»);
 *     иначе — жёлтая плашка «Решение ИИ — проверьте»;
 *   «В калькулятор» и «Поделиться»; решение сохраняется в историю с пометкой «по фото».
 * Фото только в памяти: не сохраняется ни на телефоне, ни на сервере.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { appAlert } from '@/components/app-alert';
import { PressableScale } from '@/components/motion';
import { Reveal, TypingDots } from '@/components/reveal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, SYSTEM_FONT, TileColors } from '@/constants/theme';
import { useAiWaitText } from '@/hooks/use-ai-wait-text';
import { useTheme } from '@/hooks/use-theme';
import { calculate, formatNumber, numberForInput } from '@/calculators/expression';
import { solveMath } from '@/calculators/math-photo-client';
import { clearPhotoSolution, peekPhotoSolution, setCalcInput } from '@/calculators/photo-handoff';
import { useCalcHistory } from '@/calculators/use-calc-history';
import { answerText, verifySolution, VERIFY_TEXT, type MathSolution, type Verification } from '@/calculators/verify-solution';
import { plainFormulas } from '@/chat/plain-formulas';
import { useServerAddress } from '@/chat/use-server-address';

/** Предупреждение под решением: фото и пример уходят в Gemini. */
const MATH_PHOTO_PRIVACY = 'Фото уходит в Google Gemini. Не отправляйте личные данные';

type Solving =
  | { state: 'idle' }
  | { state: 'busy' }
  | { state: 'done'; problem: string; solution: MathSolution; check: Verification }
  | { state: 'error'; message: string };

export default function CalcSolutionScreen() {
  const theme = useTheme();
  const router = useRouter();
  const address = useServerAddress();
  const history = useCalcHistory();
  // Данные с калькулятора; очищаются, когда экран закрыт (peek + clear, как у импорта расписания).
  const [input] = useState(() => peekPhotoSolution());
  useEffect(() => () => clearPhotoSolution(), []);

  const [text, setText] = useState(input?.text ?? '');
  const [solving, setSolving] = useState<Solving>({ state: 'idle' });
  const run = useRef(0);
  const waitText = useAiWaitText(solving.state === 'busy', address.ok ? address.url : null, 'ИИ решает по шагам…');

  const done = solving.state === 'done' ? solving : null;
  // Крупный ответ: если калькулятор поймал ошибку ИИ — ответ калькулятора.
  const bigAnswer = done ? (done.check.kind === 'calc-wrong' || done.check.kind === 'calc-ok' ? formatNumber(done.check.value) : answerText(done.solution.answer)) : null;
  // «В калькулятор»: числовое выражение — как есть; иначе — число-ответ, если он есть.
  const calcInput = (() => {
    const c = calculate(text);
    if (c.ok && !text.includes('=')) return text.trim();
    if (done?.solution.answer.kind === 'number') return numberForInput(done.solution.answer.value);
    return null;
  })();

  async function solve(problem: string) {
    if (!input || problem.trim() === '') return;
    if (!address.ok) {
      setSolving({ state: 'error', message: address.message });
      return;
    }
    const id = ++run.current;
    setSolving({ state: 'busy' });
    const r = await solveMath(address.url, { problem: problem.trim(), type: input.type });
    if (id !== run.current) return;
    if (!r.ok) {
      setSolving({ state: 'error', message: r.message });
      return;
    }
    const solution: MathSolution = { ...r.solution, steps: r.solution.steps.map(plainFormulas) };
    const check = verifySolution(problem, solution.answer);
    // В историю — сразу (перерешали исправленный пример — ещё одна запись), с пометкой «по фото».
    const result = check.kind === 'calc-ok' || check.kind === 'calc-wrong' ? formatNumber(check.value) : answerText(solution.answer);
    history.add({ expression: problem.trim(), result, photo: true });
    setSolving({ state: 'done', problem: problem.trim(), solution, check });
  }

  // Сразу после распознавания — решение ИИ для любого типа.
  useEffect(() => {
    if (input) solve(input.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onEdit(next: string) {
    setText(next);
    run.current++;
    setSolving({ state: 'idle' });
  }

  function toCalculator() {
    if (!calcInput) return;
    setCalcInput(calcInput);
    router.back();
  }

  async function share() {
    const lines = [`Пример: ${text.trim()}`];
    if (done) {
      lines.push('', 'Решение (ИИ):', ...done.solution.steps.map((s, i) => `${i + 1}. ${s}`), '', `Ответ: ${bigAnswer}`, checkLabel(done.check));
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
              Распознано — можно исправить:
            </ThemedText>
            <TextInput
              value={text}
              onChangeText={onEdit}
              multiline
              maxLength={200}
              style={[styles.field, { color: theme.text, backgroundColor: theme.backgroundElement }]}
              accessibilityLabel="Распознано"
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>

          {solving.state === 'idle' && (
            <PrimaryButton label="Перерешать" icon="refresh" color={TileColors.purple} disabled={text.trim() === ''} onPress={() => solve(text)} />
          )}

          {solving.state === 'busy' && (
            <View style={[styles.solving, { backgroundColor: theme.backgroundElement }]}>
              <TypingDots color={TileColors.purple} />
              <ThemedText type="small" themeColor="textSecondary">
                {waitText}
              </ThemedText>
            </View>
          )}

          {solving.state === 'error' && (
            <>
              <Notice icon="alert-circle" text={solving.message} tone="danger" />
              <PrimaryButton label="Попробовать ещё раз" icon="refresh" color={TileColors.purple} onPress={() => solve(text)} />
            </>
          )}

          {done && (
            <>
              <View style={[styles.stepsCard, { backgroundColor: theme.backgroundElement }]}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.stepsTitle}>
                  Решение ИИ по шагам
                </ThemedText>
                {done.solution.steps.map((s, i) => (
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
              </View>

              <View style={[styles.answerCard, { backgroundColor: theme.backgroundElement }]} accessibilityLabel={`Ответ: ${bigAnswer}. ${checkLabel(done.check)}`}>
                <ThemedText type="small" themeColor="textSecondary">
                  Ответ
                </ThemedText>
                <Text
                  style={[styles.answer, { color: theme.text }, (bigAnswer?.length ?? 0) > 14 && styles.answerLong]}
                  numberOfLines={3}
                  adjustsFontSizeToFit
                  minimumFontScale={0.5}
                  selectable>
                  {bigAnswer}
                </Text>
                {done.check.kind === 'calc-wrong' && done.solution.answer.kind !== 'text' && (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.strike}>
                    у ИИ: {answerText(done.solution.answer)}
                  </ThemedText>
                )}
                <CheckBadge check={done.check} />
              </View>
            </>
          )}

          <View style={styles.actions}>
            <PrimaryButton label="В калькулятор" icon="calculator" onPress={toCalculator} disabled={!calcInput} flex />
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

function checkLabel(c: Verification): string {
  switch (c.kind) {
    case 'calc-ok':
      return VERIFY_TEXT.calcOk;
    case 'calc-wrong':
      return VERIFY_TEXT.calcWrong(c.value);
    case 'subst-ok':
      return VERIFY_TEXT.substOk;
    case 'subst-fail':
      return `${VERIFY_TEXT.substFail}: не подходит ${c.bad.map(formatNumber).join(', ')}`;
    default:
      return VERIFY_TEXT.unchecked;
  }
}

/** Значок проверки кодом: зелёный (проверено), красный (ИИ ошибся), оранжевый (не проходит), жёлтый (не проверить). */
function CheckBadge({ check }: { check: Verification }) {
  const theme = useTheme();
  const ok = check.kind === 'calc-ok' || check.kind === 'subst-ok';
  const tone = ok
    ? { bg: theme.successSoft, fg: theme.success, icon: 'checkmark-circle' as const }
    : check.kind === 'calc-wrong'
      ? { bg: theme.dangerSoft, fg: theme.danger, icon: 'close-circle' as const }
      : { bg: theme.warningSoft, fg: theme.warningText, icon: 'warning' as const };
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg }]} accessibilityRole={ok ? undefined : 'alert'}>
      {/* У «✓ Проверено…» галочка уже в тексте — отдельный значок только у предупреждений. */}
      {!ok && <Ionicons name={tone.icon} size={18} color={tone.fg} />}
      <ThemedText type="smallBold" style={[styles.flex, { color: tone.fg }]}>
        {checkLabel(check)}
      </ThemedText>
    </View>
  );
}

function Notice({ icon, text, tone }: { icon: keyof typeof Ionicons.glyphMap; text: string; tone: 'danger' | 'warning' }) {
  const theme = useTheme();
  const bg = tone === 'warning' ? theme.warningSoft : theme.dangerSoft;
  const fg = tone === 'warning' ? theme.warningText : theme.danger;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]} accessibilityRole="alert">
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
  solving: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12 },
  stepsCard: { borderRadius: 14, paddingVertical: 6 },
  stepsTitle: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 10 },
  stepNum: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepNumText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  stepText: { flex: 1 },
  answerCard: { borderRadius: 14, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 6 },
  answer: { fontSize: 44, lineHeight: 52, fontWeight: '400', fontVariant: ['tabular-nums'], fontFamily: SYSTEM_FONT },
  answerLong: { fontSize: 26, lineHeight: 32 },
  strike: { textDecorationLine: 'line-through' },
  badge: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 12 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10 },
  primary: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  privacy: { textAlign: 'center' },
});
