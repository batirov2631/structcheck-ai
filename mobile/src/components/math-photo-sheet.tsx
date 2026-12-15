/**
 * Калькулятор → «С фото» (2026-12-16). Окно снизу:
 *   1) выбрать фото (камера / галерея; в вебе — файл);
 *   2) пока ИИ переписывает выражение — окно «ИИ распознаёт…» со сканирующей линией (ScanProgress);
 *   3) результат: маленькое превью фото, над полем «Распознано» (сверить), поле можно исправить:
 *      — выражение → «Посчитать»: считает КАЛЬКУЛЯТОР (код), не ИИ;
 *      — уравнение или задача → «Решить с ИИ»: режим «Любой вопрос», жёлтая плашка «Решение ИИ — проверьте»;
 *      — не читается → «Не удалось распознать, сфотографируйте ближе». Ничего не придумываем.
 * Фото уходит только на сервер и в Gemini, на телефоне и сервере не сохраняется.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { TypingDots } from '@/components/reveal';
import { ScanProgress } from '@/components/scan-progress';
import { ThemedText } from '@/components/themed-text';
import { Spacing, TileColors } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useAiWaitText } from '@/hooks/use-ai-wait-text';
import { useTheme } from '@/hooks/use-theme';
import { formatNumber, preview, toDisplayExpression } from '@/calculators/expression';
import {
  AI_SOLUTION_NOTICE,
  recognizeMathPhoto,
  solveWithAi,
  UNREADABLE_PHOTO_MESSAGE,
  type MathKind,
} from '@/calculators/math-photo-client';
import { plainFormulas } from '@/chat/plain-formulas';
import { useServerAddress } from '@/chat/use-server-address';
import { pickPhoto } from '@/photo/pick';
import { groupLabel } from '@/profile/groups';
import { useProfile } from '@/profile/profile-context';

export const MATH_PHOTO_PRIVACY = 'Фото уходит в Google Gemini. Не отправляйте личные данные';

type Stage =
  | { k: 'pick' }
  | { k: 'result'; uri: string; text: string; type: MathKind }
  | { k: 'unreadable'; uri: string }
  | { k: 'error'; message: string };

type Solution = { state: 'idle' } | { state: 'busy' } | { state: 'done'; answer: string } | { state: 'error'; message: string };

interface MathPhotoSheetProps {
  open: boolean;
  onClose: () => void;
  /** «Посчитать»: выражение уходит в строку калькулятора, считает калькулятор. */
  onCalculate: (expression: string) => void;
}

export function MathPhotoSheet({ open, onClose, onCalculate }: MathPhotoSheetProps) {
  const theme = useTheme();
  const address = useServerAddress();
  const { profile } = useProfile();
  const [stage, setStage] = useState<Stage>({ k: 'pick' });
  const [scanUri, setScanUri] = useState<string | null>(null);
  const [solution, setSolution] = useState<Solution>({ state: 'idle' });
  const run = useRef(0);
  const waitText = useAiWaitText(solution.state === 'busy', address.ok ? address.url : null, 'ИИ решает…');

  function close() {
    run.current++;
    setScanUri(null);
    setStage({ k: 'pick' });
    setSolution({ state: 'idle' });
    onClose();
  }

  async function fromPhoto(source: 'camera' | 'library') {
    if (!address.ok) {
      setStage({ k: 'error', message: address.message });
      return;
    }
    const photo = await pickPhoto(source);
    if (!photo.ok) {
      if (!photo.cancelled) setStage({ k: 'error', message: photo.message });
      return;
    }
    const uri = `data:${photo.mimeType};base64,${photo.base64}`;
    const id = ++run.current;
    setSolution({ state: 'idle' });
    setScanUri(uri);
    const r = await recognizeMathPhoto(address.url, { imageBase64: photo.base64, mimeType: photo.mimeType });
    if (id !== run.current) return; // «Отмена»
    setScanUri(null);
    if (!r.ok) {
      haptic.error();
      setStage({ k: 'error', message: r.message });
      return;
    }
    if (!r.readable) {
      haptic.error();
      setStage({ k: 'unreadable', uri });
      return;
    }
    haptic.success();
    setStage({ k: 'result', uri, type: r.type, text: r.type === 'expression' ? toDisplayExpression(r.expression) : r.expression });
  }

  async function solve(text: string) {
    if (!address.ok || text.trim() === '') return;
    const id = run.current;
    setSolution({ state: 'busy' });
    const r = await solveWithAi(address.url, text.trim(), {
      role: profile?.role ?? 'student',
      group: profile ? groupLabel(profile.groupId) : 'не указана',
    });
    if (id !== run.current) return;
    setSolution(r.ok ? { state: 'done', answer: plainFormulas(r.answer) } : { state: 'error', message: r.message });
  }

  const pickButtons = (
    <View style={styles.pickRow}>
      {Platform.OS !== 'web' && (
        <BigButton icon="camera" label="Камера" onPress={() => fromPhoto('camera')} />
      )}
      <BigButton icon="images" label={Platform.OS === 'web' ? 'Выбрать фото' : 'Галерея'} onPress={() => fromPhoto('library')} />
    </View>
  );

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Закрыть" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap} pointerEvents="box-none">
        <View style={[styles.sheet, { backgroundColor: theme.background }]}>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" onPress={close} hitSlop={10} style={styles.side}>
              <Text style={[styles.action, { color: theme.tint }]}>Закрыть</Text>
            </Pressable>
            <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
              С фото
            </Text>
            <View style={styles.side} />
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {stage.k === 'pick' && (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  Сфотографируйте пример или уравнение. ИИ перепишет его, а посчитает калькулятор.
                </ThemedText>
                {pickButtons}
              </>
            )}

            {stage.k === 'error' && (
              <>
                <Notice icon="alert-circle" text={stage.message} tone="danger" />
                {pickButtons}
              </>
            )}

            {stage.k === 'unreadable' && (
              <>
                <PhotoPreview uri={stage.uri} />
                <Notice icon="eye-off-outline" text={UNREADABLE_PHOTO_MESSAGE} tone="danger" />
                {pickButtons}
              </>
            )}

            {stage.k === 'result' && (
              <ResultBlock
                stage={stage}
                onChange={(text) => {
                  setStage({ ...stage, text });
                  if (solution.state !== 'busy') setSolution({ state: 'idle' });
                }}
                onCalculate={() => {
                  const expr = stage.text;
                  close();
                  onCalculate(expr);
                }}
                onSolve={() => solve(stage.text)}
                solution={solution}
                waitText={waitText}
                onRetake={() => {
                  setSolution({ state: 'idle' });
                  setStage({ k: 'pick' });
                }}
              />
            )}

            <ThemedText type="small" themeColor="textSecondary" style={styles.privacy}>
              {MATH_PHOTO_PRIVACY}.
            </ThemedText>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      <ScanProgress
        uri={scanUri}
        onCancel={() => {
          run.current++;
          setScanUri(null);
        }}
      />
    </Modal>
  );
}

function ResultBlock({
  stage,
  onChange,
  onCalculate,
  onSolve,
  onRetake,
  solution,
  waitText,
}: {
  stage: Extract<Stage, { k: 'result' }>;
  onChange: (text: string) => void;
  onCalculate: () => void;
  onSolve: () => void;
  onRetake: () => void;
  solution: Solution;
  waitText: string;
}) {
  const theme = useTheme();
  const isExpression = stage.type === 'expression';
  const check = isExpression ? preview(stage.text) : null;
  const label = isExpression ? 'Распознано' : stage.type === 'equation' ? 'Распознано уравнение' : 'Распознана задача';

  return (
    <>
      {/* Превью фото над полем — чтобы сверить, что ИИ переписал верно. */}
      <PhotoPreview uri={stage.uri} />
      <ThemedText type="small" themeColor="textSecondary">
        {label} — проверьте и исправьте, если нужно:
      </ThemedText>
      <TextInput
        value={stage.text}
        onChangeText={onChange}
        multiline
        maxLength={200}
        style={[styles.field, { color: theme.text, backgroundColor: theme.backgroundElement }]}
        accessibilityLabel={label}
        autoCorrect={false}
        autoCapitalize="none"
      />

      {isExpression ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {check === null ? 'Выражение пока не считается — проверьте знаки и скобки.' : `Калькулятор: = ${formatNumber(check)}`}
          </ThemedText>
          <PrimaryButton label="Посчитать" icon="calculator" onPress={onCalculate} disabled={stage.text.trim() === ''} />
        </>
      ) : (
        <>
          {solution.state === 'idle' && (
            <PrimaryButton label="Решить с ИИ" icon="sparkles" color={TileColors.purple} onPress={onSolve} disabled={stage.text.trim() === ''} />
          )}
          {solution.state === 'busy' && (
            <View style={[styles.solving, { backgroundColor: theme.backgroundElement }]}>
              <TypingDots color={TileColors.purple} />
              <ThemedText type="small" themeColor="textSecondary">
                {waitText}
              </ThemedText>
            </View>
          )}
          {solution.state === 'error' && <Notice icon="alert-circle" text={solution.message} tone="danger" />}
          {solution.state === 'done' && (
            <>
              <Notice icon="warning" text={AI_SOLUTION_NOTICE} tone="warning" />
              <View style={[styles.answer, { backgroundColor: theme.backgroundElement }]}>
                <ThemedText selectable>{solution.answer}</ThemedText>
              </View>
            </>
          )}
        </>
      )}

      <Pressable accessibilityRole="button" onPress={onRetake} style={({ pressed }) => [styles.retake, pressed && styles.pressed]}>
        <Text style={{ color: theme.tint, fontSize: 16 }}>Другое фото</Text>
      </Pressable>
    </>
  );
}

function PhotoPreview({ uri }: { uri: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.preview, { backgroundColor: theme.backgroundElement }]}>
      <Image source={{ uri }} style={styles.previewImage} resizeMode="contain" accessibilityLabel="Фото, которое распознавал ИИ" />
    </View>
  );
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

function BigButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={[styles.bigButton, { backgroundColor: theme.backgroundElement }]}>
      <Ionicons name={icon} size={26} color={theme.tint} />
      <Text style={[styles.bigLabel, { color: theme.text }]}>{label}</Text>
    </PressableScale>
  );
}

function PrimaryButton({
  label,
  icon,
  onPress,
  disabled,
  color,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.primary, { backgroundColor: color ?? theme.primary }]}>
      <Ionicons name={icon} size={18} color="#FFFFFF" />
      <Text style={styles.primaryText}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 16, borderTopRightRadius: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  side: { width: 90 },
  title: { fontSize: 17, fontWeight: '600' },
  action: { fontSize: 17 },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: Spacing.three },
  pickRow: { flexDirection: 'row', gap: 12 },
  bigButton: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 20, borderRadius: 16 },
  bigLabel: { fontSize: 16, fontWeight: '600' },
  preview: { height: 120, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  previewImage: { width: '100%', height: '100%' },
  field: { fontSize: 20, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, minHeight: 52 },
  primary: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 14 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  solving: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12 },
  answer: { padding: 14, borderRadius: 12 },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 12 },
  flex: { flex: 1 },
  retake: { alignItems: 'center', paddingVertical: 8 },
  pressed: { opacity: 0.6 },
  privacy: { textAlign: 'center' },
});
