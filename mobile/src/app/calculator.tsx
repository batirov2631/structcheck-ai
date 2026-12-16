/**
 * «Расчёты → Калькулятор» (2026-12-16). Считает код (calculators/expression.ts), не ИИ.
 * Сверху переключатель «Обычный | Инженерный» (запоминается):
 *   «Обычный» — ровно как калькулятор iPhone, 4 × 5 крупных кнопок;
 *   «Инженерный» — над цифрами выезжает блок функций 7 × 2 (кнопки меньше), цифры чуть ниже.
 * Отклик как на iPhone: кнопка светлеет/темнеет, чуть уменьшается, лёгкая вибрация;
 * выбранная операция (÷ × − +) — белая с оранжевым знаком, пока не введено следующее число.
 * Под результатом — «История» (часы) и крупная «Решить по фото»: ИИ переписывает пример с фото,
 * дальше экран «Решение по фото» (app/calc-solution.tsx).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { appAlert } from '@/components/app-alert';
import { ScanProgress } from '@/components/scan-progress';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { SYSTEM_FONT, TileColors } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { EMPTY_INPUT, pressKey, type InputState } from '@/calculators/calc-input';
import { activeOperator, BASIC_ROWS, CALC_MODE_LABELS, FUNCTION_ROWS, type CalcMode, type KeyDef, type KeyKind, type PadKey } from '@/calculators/calc-layout';
import { useCalcHistory } from '@/calculators/use-calc-history';
import { useCalcMode } from '@/calculators/use-calc-mode';
import { calculate, formatNumber, numberForInput, preview, toDisplayExpression, type AngleMode } from '@/calculators/expression';
import { recognizeMathPhoto, UNREADABLE_PHOTO_MESSAGE } from '@/calculators/math-photo-client';
import { clearCalcInput, peekCalcInput, setPhotoSolution } from '@/calculators/photo-handoff';
import type { CalcHistoryEntry } from '@/calculators/calc-history';
import { useServerAddress } from '@/chat/use-server-address';
import { pickPhoto } from '@/photo/pick';

const GAP = 12;
const FN_GAP = 8;
const MAX_PAD_WIDTH = 420;
const PHOTO_ROW_H = 60; // кнопки 48 + отступ
const DISPLAY_MIN = 118; // строка выражения 30 + результат 74 + отступ
const MODE_MS = 280;

type KeyColors = { bg: string; pressed: string; fg: string };

export default function CalculatorScreen() {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const reduced = useReducedMotion();
  const address = useServerAddress();
  const history = useCalcHistory();
  const calcMode = useCalcMode();
  const [input, setInput] = useState<InputState>(EMPTY_INPUT);
  const [angle, setAngle] = useState<AngleMode>('deg');
  const [error, setError] = useState<string | null>(null);
  // Что посчитали последним «=» — строкой над результатом («12×3 =»).
  const [evaluatedFrom, setEvaluatedFrom] = useState<string | null>(null);
  const [lastPreview, setLastPreview] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [scanUri, setScanUri] = useState<string | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const run = useRef(0);

  const scientific = calcMode.mode === 'scientific';
  const live = input.justEvaluated ? null : preview(input.expr, angle);

  function apply(next: InputState) {
    setInput(next);
    setError(null);
    if (!next.justEvaluated) setEvaluatedFrom(null);
    const p = preview(next.expr, angle);
    if (p !== null || next.expr === '') setLastPreview(p);
  }

  // Открыли калькулятор — история с телефона (могли сбросить все данные в Профиле).
  const reloadHistory = history.reload;
  useEffect(() => {
    reloadHistory();
  }, [reloadHistory]);

  // Вернулись с «Решения по фото» кнопкой «В калькулятор».
  useFocusEffect(
    useCallback(() => {
      const expr = peekCalcInput();
      if (expr !== null) {
        clearCalcInput();
        setInput({ expr, justEvaluated: false });
        setError(null);
        setEvaluatedFrom(null);
        setLastPreview(preview(expr, 'deg'));
      }
    }, []),
  );

  function evaluate(expr: string) {
    if (expr.trim() === '') return;
    const r = calculate(expr, angle);
    if (!r.ok) {
      haptic.error();
      setError(r.error);
      return;
    }
    history.add({ expression: expr, result: formatNumber(r.value) });
    setEvaluatedFrom(expr);
    setError(null);
    setLastPreview(r.value);
    setInput({ expr: numberForInput(r.value), justEvaluated: true });
  }

  function press(k: PadKey) {
    if (k === 'mode') {
      const m = angle === 'deg' ? 'rad' : 'deg';
      setAngle(m);
      setLastPreview(preview(input.expr, m));
      return;
    }
    if (k === '=') {
      evaluate(input.expr);
      return;
    }
    apply(pressKey(input, k));
  }

  // ---- «Решить по фото» ----
  async function fromPhoto(source: 'camera' | 'library') {
    if (!address.ok) {
      appAlert('Сервер ИИ недоступен', address.message);
      return;
    }
    const photo = await pickPhoto(source);
    if (!photo.ok) {
      if (!photo.cancelled) appAlert('Фото не открылось', photo.message);
      return;
    }
    const uri = `data:${photo.mimeType};base64,${photo.base64}`;
    const id = ++run.current;
    setScanUri(uri);
    const r = await recognizeMathPhoto(address.url, { imageBase64: photo.base64, mimeType: photo.mimeType });
    if (id !== run.current) return; // «Отмена»
    setScanUri(null);
    if (!r.ok) {
      haptic.error();
      appAlert('Не получилось', r.message);
      return;
    }
    if (!r.readable) {
      haptic.error();
      appAlert('Не читается', UNREADABLE_PHOTO_MESSAGE);
      return;
    }
    haptic.success();
    setPhotoSolution({ uri, type: r.type, text: r.type === 'expression' ? toDisplayExpression(r.expression) : r.expression });
    router.push('/calc-solution');
  }

  function onPhotoPress() {
    haptic.light();
    if (Platform.OS === 'web') {
      fromPhoto('library');
      return;
    }
    appAlert('Решить по фото', 'Сфотографируйте пример или уравнение. ИИ перепишет его, посчитает калькулятор.', [
      { text: 'Камера', onPress: () => fromPhoto('camera') },
      { text: 'Галерея', onPress: () => fromPhoto('library') },
      { text: 'Отмена', style: 'cancel' },
    ]);
  }

  // ---- размеры: всё помещается без прокрутки ----
  const bottomPad = Math.max(16, insets.bottom + 6);
  const padWidth = Math.max(0, Math.min(area.width - 32, MAX_PAD_WIDTH));
  const colW = (padWidth - GAP * 3) / 4;
  const avail = area.height - bottomPad - PHOTO_ROW_H - DISPLAY_MIN;
  const basicH = Math.floor(Math.max(44, Math.min(colW, (avail - GAP * 4) / 5, 90)));
  const sciH = Math.floor(Math.max(34, Math.min(colW, (avail - GAP * 4 - FN_GAP - GAP) / (5 + 2 * 0.6), 80)));
  const fnH = Math.max(26, Math.round(sciH * 0.6));
  const fnBlockH = fnH * 2 + FN_GAP + GAP;
  const fnW = (padWidth - FN_GAP * 6) / 7;
  const digitFont = Math.round(Math.min(colW, sciH) * 0.46);

  // Плавный переход между режимами: блок функций выезжает, цифры чуть сжимаются по высоте.
  const keyH = useSharedValue(basicH);
  const blockH = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (area.height === 0 || !calcMode.ready) return;
    const h = scientific ? sciH : basicH;
    const b = scientific ? fnBlockH : 0;
    if (!placed.current || reduced) {
      placed.current = true;
      keyH.set(h);
      blockH.set(b);
      return;
    }
    const cfg = { duration: MODE_MS, easing: Easing.out(Easing.cubic) };
    keyH.set(withTiming(h, cfg));
    blockH.set(withTiming(b, cfg));
  }, [scientific, basicH, sciH, fnBlockH, area.height, calcMode.ready, reduced, keyH, blockH]);

  const blockStyle = useAnimatedStyle(() => ({
    height: blockH.get(),
    opacity: fnBlockH > 0 ? Math.min(1, blockH.get() / fnBlockH) : 0,
  }));

  const resultValue = input.justEvaluated ? (lastPreview ?? 0) : (live ?? lastPreview);
  const resultText = error ?? (resultValue === null ? '0' : formatNumber(resultValue));
  const resultColor = error ? theme.danger : input.justEvaluated || input.expr === '' ? theme.text : theme.textSecondary;
  const shownExpr = input.justEvaluated ? (evaluatedFrom ? `${evaluatedFrom} =` : '') : input.expr;
  const selectedOp = activeOperator(input.expr, input.justEvaluated);

  const colors: Record<KeyKind | 'sci' | 'selected', KeyColors> = {
    digit: dark ? { bg: '#333336', pressed: '#737373', fg: '#FFFFFF' } : { bg: '#FFFFFF', pressed: '#D1D1D6', fg: '#000000' },
    fn: dark ? { bg: '#5A5A5E', pressed: '#8E8E93', fg: '#FFFFFF' } : { bg: '#D4D4D9', pressed: '#B4B4BA', fg: '#000000' },
    op: { bg: TileColors.orange, pressed: '#FFC680', fg: '#FFFFFF' },
    selected: { bg: '#FFFFFF', pressed: '#F2D2AE', fg: TileColors.orange },
    sci: dark ? { bg: '#232325', pressed: '#4A4A4E', fg: '#FFFFFF' } : { bg: '#E5E5EA', pressed: '#C7C7CC', fg: '#000000' },
  };

  return (
    <ThemedView type="background" style={styles.container}>
      <Stack.Screen options={{ title: 'Калькулятор' }} />
      <View style={[styles.segment, padWidth > 0 && { width: padWidth }]}>
        <SegmentedControl<CalcMode>
          options={[
            { value: 'basic', label: CALC_MODE_LABELS.basic },
            { value: 'scientific', label: CALC_MODE_LABELS.scientific },
          ]}
          value={calcMode.mode}
          onChange={calcMode.setMode}
          accessibilityLabel="Режим калькулятора"
        />
      </View>

      <View
        style={[styles.body, { paddingBottom: bottomPad }]}
        onLayout={(e) => setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        {/* Экран: выражение и результат — справа, внизу. */}
        <View style={[styles.display, { width: padWidth > 0 ? padWidth : '100%' }]}>
          <Text
            style={[styles.expr, { color: theme.textSecondary }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            accessibilityLabel={`Выражение: ${shownExpr || 'пусто'}`}>
            {shownExpr || ' '}
          </Text>
          <Text
            style={[styles.result, error ? styles.resultError : null, { color: resultColor }]}
            numberOfLines={error ? 2 : 1}
            adjustsFontSizeToFit
            minimumFontScale={0.4}
            accessibilityRole="text"
            accessibilityLiveRegion="polite"
            selectable>
            {resultText}
          </Text>
          {scientific && <Text style={[styles.modeBadge, { color: theme.textSecondary }]}>{angle === 'deg' ? 'Град' : 'Рад'}</Text>}
        </View>

        {area.width > 0 && (
          <>
            {/* «История» и «Решить по фото» — над клавиатурой, видны сразу. */}
            <View style={[styles.photoRow, { width: padWidth }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="История вычислений"
                hitSlop={6}
                onPress={() => {
                  haptic.light();
                  setHistoryOpen(true);
                }}
                style={({ pressed }) => [styles.historyButton, { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement }]}>
                <Ionicons name="time-outline" size={24} color={theme.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Решить по фото"
                accessibilityHint="Камера или галерея: ИИ перепишет пример, посчитает калькулятор"
                onPress={onPhotoPress}
                style={({ pressed }) => [styles.photoButton, { backgroundColor: theme.primary }, pressed && styles.photoPressed]}>
                <Ionicons name="camera" size={22} color="#FFFFFF" />
                <Text style={styles.photoText}>Решить по фото</Text>
              </Pressable>
            </View>

            {/* Блок функций «Инженерного» — выезжает над цифрами. */}
            <Animated.View
              style={[styles.fnBlock, { width: padWidth }, blockStyle]}
              pointerEvents={scientific ? 'auto' : 'none'}
              accessibilityElementsHidden={!scientific}
              importantForAccessibility={scientific ? 'auto' : 'no-hide-descendants'}>
              {FUNCTION_ROWS.map((row, r) => (
                <View key={r} style={[styles.row, { gap: FN_GAP, marginBottom: r === 0 ? FN_GAP : GAP }]}>
                  {row.map((k) => (
                    <CalcButton
                      key={k.key}
                      def={k.key === 'mode' ? { ...k, label: angle === 'deg' ? 'Град' : 'Рад' } : k}
                      a11y={k.key === 'mode' ? (angle === 'deg' ? 'Углы в градусах. Переключить на радианы' : 'Углы в радианах. Переключить на градусы') : undefined}
                      width={fnW}
                      height={fnH}
                      colors={colors.sci}
                      fontSize={Math.round(Math.min(fnW, fnH) * (k.label.length > 2 ? 0.36 : 0.44))}
                      reduced={reduced}
                      onPress={() => press(k.key)}
                    />
                  ))}
                </View>
              ))}
            </Animated.View>

            <View style={[{ width: padWidth, gap: GAP }]}>
              {BASIC_ROWS.map((row, r) => (
                <View key={r} style={[styles.row, { gap: GAP }]}>
                  {row.map((k) => {
                    const selected = k.kind === 'op' && k.key === selectedOp;
                    return (
                      <CalcButton
                        key={k.key}
                        def={k.key === 'C' ? { ...k, label: input.expr === '' ? 'AC' : 'C' } : k}
                        width={colW}
                        height={keyH}
                        colors={selected ? colors.selected : colors[k.kind]}
                        fontSize={k.kind === 'fn' ? Math.round(digitFont * 0.82) : digitFont}
                        selected={selected}
                        shadow={k.kind === 'digit' && !dark}
                        reduced={reduced}
                        onPress={() => press(k.key)}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </>
        )}
      </View>

      <HistorySheet
        open={historyOpen}
        items={history.items}
        onClose={() => setHistoryOpen(false)}
        onPick={(expression) => {
          setHistoryOpen(false);
          apply({ expr: expression, justEvaluated: false });
        }}
        onClear={history.clear}
      />
      <ScanProgress
        uri={scanUri}
        onCancel={() => {
          run.current++;
          setScanUri(null);
        }}
      />
    </ThemedView>
  );
}

/**
 * Кнопка как на iPhone: при нажатии цвет светлеет/темнеет, кнопка чуть уменьшается, лёгкая вибрация.
 * height — число или анимируемое значение (цифры при смене режима).
 */
function CalcButton({
  def,
  a11y,
  width,
  height,
  colors,
  fontSize,
  selected,
  shadow,
  reduced,
  onPress,
}: {
  def: KeyDef;
  a11y?: string;
  width: number;
  height: number | SharedValue<number>;
  colors: KeyColors;
  fontSize: number;
  selected?: boolean;
  shadow?: boolean;
  reduced: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    height: typeof height === 'number' ? height : height.get(),
    transform: [{ scale: scale.get() }],
  }));
  return (
    <Animated.View style={[{ width }, animated]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={a11y ?? def.a11y ?? def.label}
        accessibilityState={selected ? { selected: true } : undefined}
        onPressIn={() => {
          haptic.light();
          if (!reduced) scale.set(withTiming(0.93, { duration: 70 }));
        }}
        onPressOut={() => {
          if (!reduced) scale.set(withTiming(1, { duration: 180 }));
        }}
        onPress={onPress}
        style={({ pressed }) => [styles.key, { backgroundColor: pressed ? colors.pressed : colors.bg }, shadow && styles.keyShadow]}>
        <Text style={[styles.keyText, { color: colors.fg, fontSize }, def.kind === 'op' && styles.keyOp]} allowFontScaling={false}>
          {def.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function HistorySheet({
  open,
  items,
  onClose,
  onPick,
  onClear,
}: {
  open: boolean;
  items: CalcHistoryEntry[];
  onClose: () => void;
  onPick: (expression: string) => void;
  onClear: () => void;
}) {
  const theme = useTheme();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Закрыть историю" />
      <View style={[styles.sheet, { backgroundColor: theme.background }]}>
        <View style={styles.sheetHeader}>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
            <Text style={[styles.sheetAction, { color: theme.tint }]}>Закрыть</Text>
          </Pressable>
          <Text style={[styles.sheetTitle, { color: theme.text }]}>История</Text>
          <Pressable accessibilityRole="button" onPress={onClear} hitSlop={10} disabled={items.length === 0}>
            <Text style={[styles.sheetAction, { color: items.length === 0 ? theme.textSecondary : theme.danger }]}>Очистить</Text>
          </Pressable>
        </View>
        {items.length === 0 ? (
          <ThemedText themeColor="textSecondary" style={styles.empty}>
            Пока пусто. Здесь появятся последние 20 вычислений.
          </ThemedText>
        ) : (
          <ScrollView contentContainerStyle={styles.historyList}>
            <View style={[styles.historyCard, { backgroundColor: theme.backgroundElement }]}>
              {items.map((h, i) => {
                // Уравнение с фото в строку калькулятора не вернёшь — запись только для чтения.
                const usable = preview(h.expression) !== null;
                return (
                  <Pressable
                    key={`${i}-${h.expression}`}
                    accessibilityRole={usable ? 'button' : 'text'}
                    accessibilityLabel={`${h.photo ? 'По фото. ' : ''}${h.expression} равно ${h.result}${usable ? '. Вернуть в строку' : ''}`}
                    disabled={!usable}
                    onPress={() => onPick(h.expression)}
                    style={({ pressed }) => [
                      styles.historyRow,
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                      pressed && { backgroundColor: theme.backgroundSelected },
                    ]}>
                    {h.photo && (
                      <View style={styles.photoTag}>
                        <Ionicons name="camera" size={13} color={theme.textSecondary} />
                        <Text style={[styles.photoTagText, { color: theme.textSecondary }]}>по фото</Text>
                      </View>
                    )}
                    <Text style={[styles.historyExpr, { color: theme.textSecondary }]} numberOfLines={2}>
                      {h.expression}
                    </Text>
                    <Text style={[styles.historyResult, { color: theme.text }]} numberOfLines={1}>
                      = {h.result}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  segment: { alignSelf: 'center', paddingTop: 8, paddingBottom: 4, width: '100%', maxWidth: MAX_PAD_WIDTH },
  body: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  display: { flex: 1, minHeight: DISPLAY_MIN - 6, justifyContent: 'flex-end', alignItems: 'flex-end', paddingBottom: 8, paddingHorizontal: 4 },
  expr: { fontSize: 24, lineHeight: 30, textAlign: 'right', fontFamily: SYSTEM_FONT },
  result: { fontSize: 64, lineHeight: 74, fontWeight: '300', textAlign: 'right', fontVariant: ['tabular-nums'], fontFamily: SYSTEM_FONT },
  resultError: { fontSize: 28, lineHeight: 36, fontWeight: '500' },
  modeBadge: { position: 'absolute', left: 4, bottom: 14, fontSize: 13, fontWeight: '600' },
  photoRow: { flexDirection: 'row', gap: 10, height: 48, marginBottom: PHOTO_ROW_H - 48 },
  historyButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  photoButton: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  photoPressed: { opacity: 0.75 },
  photoText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600', fontFamily: SYSTEM_FONT },
  fnBlock: { overflow: 'hidden' },
  row: { flexDirection: 'row' },
  key: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  keyShadow: { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  keyText: { fontFamily: SYSTEM_FONT, fontWeight: '500' },
  keyOp: { fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingBottom: 24, width: '100%', maxWidth: 640, alignSelf: 'center' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  sheetTitle: { fontSize: 17, fontWeight: '600' },
  sheetAction: { fontSize: 17 },
  empty: { paddingHorizontal: 20, paddingVertical: 24, textAlign: 'center' },
  historyList: { paddingHorizontal: 16, paddingBottom: 16 },
  historyCard: { borderRadius: 12, overflow: 'hidden' },
  historyRow: { paddingHorizontal: 16, paddingVertical: 10, alignItems: 'flex-end' },
  photoTag: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginBottom: -16 },
  photoTagText: { fontSize: 12, fontWeight: '600' },
  historyExpr: { fontSize: 15, textAlign: 'right' },
  historyResult: { fontSize: 20, fontWeight: '600', textAlign: 'right' },
});
