/**
 * «Расчёты → Инструменты → Калькулятор» (2026-12-16). Считает код (calculators/expression.ts), не ИИ.
 * Вид как калькулятор iPhone: строка выражения, крупный результат (обновляется по мере ввода),
 * сетка 5 × 7 круглых кнопок, широкий «0». История — последние 20 вычислений.
 * «С фото»: ИИ только переписывает выражение с фото, считает калькулятор (components/math-photo-sheet.tsx).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MathPhotoSheet } from '@/components/math-photo-sheet';
import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { SYSTEM_FONT, TileColors } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { EMPTY_INPUT, pressKey, type CalcKey, type InputState } from '@/calculators/calc-input';
import { useCalcHistory } from '@/calculators/use-calc-history';
import { calculate, formatNumber, numberForInput, preview, type AngleMode } from '@/calculators/expression';

type KeyKind = 'digit' | 'fn' | 'op';
type KeyDef = { key: CalcKey | '=' | 'mode'; label: string; kind: KeyKind; wide?: boolean; a11y?: string };

const K = (key: KeyDef['key'], label: string, kind: KeyKind, a11y?: string, wide?: boolean): KeyDef => ({ key, label, kind, a11y, wide });

/** Раскладка 5 × 7, «0» — двойной ширины (решение автора 2026-12-16). */
const ROWS: KeyDef[][] = [
  [K('mode', 'Град', 'fn', 'Градусы или радианы'), K('sin', 'sin', 'fn'), K('cos', 'cos', 'fn'), K('tan', 'tan', 'fn'), K('ln', 'ln', 'fn')],
  [K('log', 'log', 'fn'), K('²', 'x²', 'fn', 'Квадрат'), K('^', 'xʸ', 'fn', 'Степень'), K('√', '√', 'fn', 'Корень'), K('ⁿ√', 'ⁿ√', 'fn', 'Корень n-й степени')],
  [K('(', '(', 'fn'), K(')', ')', 'fn'), K('π', 'π', 'fn', 'Пи'), K('e', 'e', 'fn', 'Число e'), K('÷', '÷', 'op', 'Разделить')],
  [K('C', 'C', 'fn', 'Очистить'), K('7', '7', 'digit'), K('8', '8', 'digit'), K('9', '9', 'digit'), K('×', '×', 'op', 'Умножить')],
  [K('±', '±', 'fn', 'Сменить знак'), K('4', '4', 'digit'), K('5', '5', 'digit'), K('6', '6', 'digit'), K('−', '−', 'op', 'Минус')],
  [K('%', '%', 'fn', 'Процент'), K('1', '1', 'digit'), K('2', '2', 'digit'), K('3', '3', 'digit'), K('+', '+', 'op', 'Плюс')],
  [K('⌫', '⌫', 'fn', 'Стереть'), K('0', '0', 'digit', undefined, true), K(',', ',', 'digit', 'Запятая'), K('=', '=', 'op', 'Равно')],
];

const GAP = 10;
const MAX_PAD_WIDTH = 420;

export default function CalculatorScreen() {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const history = useCalcHistory();
  const [input, setInput] = useState<InputState>(EMPTY_INPUT);
  const [mode, setMode] = useState<AngleMode>('deg');
  const [error, setError] = useState<string | null>(null);
  // Что посчитали последним «=» — строкой над результатом («12×3 =»).
  const [evaluatedFrom, setEvaluatedFrom] = useState<string | null>(null);
  const [lastPreview, setLastPreview] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [area, setArea] = useState({ width: 0, height: 0 });

  const live = input.justEvaluated ? null : preview(input.expr, mode);

  function apply(next: InputState) {
    setInput(next);
    setError(null);
    if (!next.justEvaluated) setEvaluatedFrom(null);
    const p = preview(next.expr, mode);
    if (p !== null || next.expr === '') setLastPreview(p);
  }

  function evaluate(expr: string) {
    if (expr.trim() === '') return;
    const r = calculate(expr, mode);
    if (!r.ok) {
      haptic.error();
      setError(r.error);
      return;
    }
    haptic.light();
    history.add({ expression: expr, result: formatNumber(r.value) });
    setEvaluatedFrom(expr);
    setError(null);
    setLastPreview(r.value);
    setInput({ expr: numberForInput(r.value), justEvaluated: true });
  }

  function press(k: KeyDef['key']) {
    if (k === 'mode') {
      haptic.light();
      const m = mode === 'deg' ? 'rad' : 'deg';
      setMode(m);
      setLastPreview(preview(input.expr, m));
      return;
    }
    if (k === '=') {
      evaluate(input.expr);
      return;
    }
    apply(pressKey(input, k));
  }

  // Размер кнопок — по ширине и высоте экрана: на 390 px ≈ 60, на большом экране — не шире 420 px всей сетки.
  const padWidth = Math.min(area.width - 32, MAX_PAD_WIDTH);
  const byWidth = (padWidth - GAP * 4) / 5;
  const byHeight = (area.height * 0.7 - GAP * 6) / 7;
  const size = Math.max(40, Math.floor(Math.min(byWidth, byHeight, 84)));

  const resultValue = input.justEvaluated ? (lastPreview ?? 0) : (live ?? lastPreview);
  const resultText = error ?? (resultValue === null ? '0' : formatNumber(resultValue));
  const resultColor = error ? theme.danger : input.justEvaluated || input.expr === '' ? theme.text : theme.textSecondary;
  const shownExpr = input.justEvaluated ? (evaluatedFrom ? `${evaluatedFrom} =` : '') : input.expr;

  const keyColors: Record<KeyKind, { bg: string; fg: string }> = {
    digit: { bg: dark ? '#333336' : '#FFFFFF', fg: theme.text },
    fn: { bg: dark ? '#5A5A5E' : '#D9D9DE', fg: theme.text },
    op: { bg: TileColors.orange, fg: '#FFFFFF' },
  };

  return (
    <ThemedView type="background" style={styles.container}>
      <Stack.Screen options={{ title: 'Калькулятор' }} />
      {/* Кнопки — по правому краю клавиатуры (на широком экране тоже). */}
      <View style={[styles.toolbar, padWidth > 0 && { width: padWidth, alignSelf: 'center', paddingHorizontal: 0 }]}>
        <ToolbarButton icon="time-outline" label="История" onPress={() => setHistoryOpen(true)} />
        <ToolbarButton icon="camera-outline" label="С фото" onPress={() => setPhotoOpen(true)} />
      </View>

      <View style={[styles.body, { paddingBottom: Math.max(20, insets.bottom + 8) }]} onLayout={(e) => setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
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
          {mode === 'rad' && <Text style={[styles.modeBadge, { color: theme.textSecondary }]}>Рад</Text>}
        </View>

        {area.width > 0 && (
          <View style={[styles.pad, { width: padWidth, gap: GAP }]}>
            {ROWS.map((row, r) => (
              <View key={r} style={[styles.row, { gap: GAP }]}>
                {row.map((k) => {
                  const c = keyColors[k.kind];
                  const label = k.key === 'mode' ? (mode === 'deg' ? 'Град' : 'Рад') : k.label;
                  const w = k.wide ? size * 2 + GAP : size;
                  const fontSize = k.kind === 'digit' || k.kind === 'op' ? Math.round(size * 0.46) : Math.round(size * (label.length > 2 ? 0.3 : 0.38));
                  return (
                    <PressableScale
                      key={k.key}
                      accessibilityRole="button"
                      accessibilityLabel={k.key === 'mode' ? (mode === 'deg' ? 'Углы в градусах. Переключить на радианы' : 'Углы в радианах. Переключить на градусы') : (k.a11y ?? k.label)}
                      onPress={() => press(k.key)}
                      scaleTo={0.94}
                      style={[
                        styles.key,
                        { width: w, height: size, borderRadius: size / 2, backgroundColor: c.bg },
                        // «0» стоит над колонкой «1», как на iPhone.
                        k.wide && { alignItems: 'flex-start', paddingLeft: size / 2 - fontSize * 0.28 },
                        k.kind === 'digit' && !dark && styles.keyShadow,
                      ]}>
                      <Text style={[styles.keyText, { color: c.fg, fontSize }, k.kind === 'op' && styles.keyOp]}>{label}</Text>
                    </PressableScale>
                  );
                })}
              </View>
            ))}
          </View>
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
      <MathPhotoSheet
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        onCalculate={(expression) => {
          setPhotoOpen(false);
          setInput({ expr: expression, justEvaluated: false });
          evaluate(expression);
        }}
      />
    </ThemedView>
  );
}

function ToolbarButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.toolButton, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
      <Ionicons name={icon} size={18} color={theme.tint} />
      <Text style={[styles.toolText, { color: theme.tint }]}>{label}</Text>
    </Pressable>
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
  items: { expression: string; result: string }[];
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
              {items.map((h, i) => (
                <Pressable
                  key={`${i}-${h.expression}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${h.expression} равно ${h.result}. Вернуть в строку`}
                  onPress={() => onPick(h.expression)}
                  style={({ pressed }) => [
                    styles.historyRow,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                    pressed && { backgroundColor: theme.backgroundSelected },
                  ]}>
                  <Text style={[styles.historyExpr, { color: theme.textSecondary }]} numberOfLines={2}>
                    {h.expression}
                  </Text>
                  <Text style={[styles.historyResult, { color: theme.text }]} numberOfLines={1}>
                    = {h.result}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingHorizontal: 16, paddingTop: 8 },
  toolButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  toolText: { fontSize: 15, fontWeight: '600', fontFamily: SYSTEM_FONT },
  pressed: { opacity: 0.6 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  display: { flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end', paddingBottom: 12, paddingHorizontal: 4 },
  expr: { fontSize: 24, lineHeight: 30, textAlign: 'right', fontFamily: SYSTEM_FONT },
  result: { fontSize: 64, lineHeight: 74, fontWeight: '300', textAlign: 'right', fontVariant: ['tabular-nums'], fontFamily: SYSTEM_FONT },
  resultError: { fontSize: 28, lineHeight: 36, fontWeight: '500' },
  modeBadge: { position: 'absolute', left: 4, bottom: 18, fontSize: 13, fontWeight: '600' },
  pad: {},
  row: { flexDirection: 'row' },
  key: { alignItems: 'center', justifyContent: 'center' },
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
  historyExpr: { fontSize: 15, textAlign: 'right' },
  historyResult: { fontSize: 20, fontWeight: '600', textAlign: 'right' },
});
