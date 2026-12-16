/**
 * «Координаты: расстояния, углы, площадь» — инструмент Школы инженерии (учебный расчёт по формулам геодезии).
 *  - «Стороны и площадь»: таблица точек (№, X, Y), минимум 2; стороны с длиной и дирекционным углом,
 *    при 3 и более точках — площадь по Гауссу (м² и га), периметр, предупреждение о пересечении сторон.
 *  - «Прямая задача»: точка + длина + дирекционный угол → координаты второй точки.
 * Считает код (core/geodesy) по кнопке «Рассчитать»; поменяли поле — результат скрывается.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ActionSheet, type SheetGroup } from '@/components/action-sheet';
import { PressableScale } from '@/components/motion';
import { FormField } from '@/components/number-field';
import { SegmentedControl } from '@/components/segmented-control';
import { StepsBlock } from '@/components/steps-block';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  CalcButton,
  FillButton,
  Notes,
  PdfButton,
  ResultCard,
  ResultRow,
  ToolBadge,
  toolStyles,
  WarningLine,
} from '@/components/tool-screen';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { formatNumber, parseNumber } from '@/calculators/engine';
import type { NumberField } from '@/calculators/types';
import {
  analyzePoints,
  COORDINATE_EXAMPLES,
  direct,
  DIRECT_EXAMPLE,
  directSteps,
  formatDeg,
  formatDms,
  inverseSteps,
  parseAngle,
  parsePointRows,
  toHectares,
  type Point,
  type PointRow,
  type PolygonResult,
} from '@/core/geodesy/coordinates';
import {
  COORDINATES_NOTES,
  coordinatesDirectReport,
  coordinatesInverseReport,
  crossingWarnings,
} from '@/report/school-tools-report';
import { toolReportFileName } from '@/report/tool-report';

type Mode = 'inverse' | 'direct';
const MODES = [
  { value: 'inverse', label: 'Стороны и площадь' },
  { value: 'direct', label: 'Прямая задача' },
] as const;

interface Row extends PointRow {
  id: number;
}

type InverseOutcome =
  | { ok: true; points: Point[]; result: PolygonResult }
  | { ok: false; errors: Record<string, string>; message?: string };

type DirectKey = 'x' | 'y' | 'length' | 'alpha';
type DirectOutcome =
  | { ok: true; from: Point; length: number; alpha: number; to: Point }
  | { ok: false; errors: Partial<Record<DirectKey, string>> };

const DIRECT_FIELDS: Record<DirectKey, NumberField> = {
  x: { kind: 'number', key: 'x', label: 'X₁', unit: 'м', range: 'any' },
  y: { kind: 'number', key: 'y', label: 'Y₁', unit: 'м', range: 'any' },
  length: { kind: 'number', key: 'length', label: 'Длина d', unit: 'м' },
  alpha: { kind: 'number', key: 'alpha', label: 'Дирекционный угол α', range: 'any', hint: '36,8699 или 36-52-12 (градусы-минуты-секунды)' },
};

const m3 = (x: number) => formatNumber(x, 3);

export default function CoordinatesScreen() {
  const theme = useTheme();
  const [mode, setMode] = useState<Mode>('inverse');
  const nextId = useRef(3);
  const [rows, setRows] = useState<Row[]>([
    { id: 1, x: '', y: '' },
    { id: 2, x: '', y: '' },
  ]);
  const [inv, setInv] = useState<InverseOutcome | null>(null);
  const [dir, setDir] = useState<Record<DirectKey, string>>({ x: '', y: '', length: '', alpha: '' });
  const [dirOut, setDirOut] = useState<DirectOutcome | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  function setCell(id: number, key: 'x' | 'y', v: string) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [key]: v } : r)));
    setInv(null);
  }
  function addRow() {
    setRows((rs) => [...rs, { id: nextId.current++, x: '', y: '' }]);
    setInv(null);
  }
  function removeRow(id: number) {
    setRows((rs) => (rs.length <= 2 ? rs : rs.filter((r) => r.id !== id)));
    setInv(null);
  }
  function fillPoints(points: Point[]) {
    setRows(points.map((p) => ({ id: nextId.current++, x: String(p.x), y: String(p.y) })));
    setMode('inverse');
    setInv(null);
  }
  function setDirValue(key: DirectKey, v: string) {
    setDir((s) => ({ ...s, [key]: v }));
    setDirOut(null);
  }

  function calculate() {
    if (mode === 'inverse') {
      const parsed = parsePointRows(rows, parseNumber);
      const out: InverseOutcome = parsed.ok ? { ok: true, points: parsed.points, result: analyzePoints(parsed.points) } : parsed;
      setInv(out);
      if (out.ok) haptic.success();
      else haptic.error();
      return;
    }
    const errors: Partial<Record<DirectKey, string>> = {};
    const x = parseNumber(dir.x);
    const y = parseNumber(dir.y);
    const length = parseNumber(dir.length);
    const alpha = parseAngle(dir.alpha);
    if (!Number.isFinite(x)) errors.x = 'Число, например 125,40';
    if (!Number.isFinite(y)) errors.y = 'Число, например 125,40';
    if (!Number.isFinite(length) || length <= 0) errors.length = 'Больше 0';
    if (!Number.isFinite(alpha) || alpha < 0 || alpha >= 360) errors.alpha = 'Угол 0–360°: 36,8699 или 36-52-12';
    if (Object.keys(errors).length > 0) {
      setDirOut({ ok: false, errors });
      haptic.error();
      return;
    }
    const from = { x, y };
    setDirOut({ ok: true, from, length, alpha, to: direct(from, length, alpha) });
    haptic.success();
  }

  const sheetGroups: SheetGroup[] = [
    {
      title: 'Примеры',
      items: [
        ...COORDINATE_EXAMPLES.map((ex) => ({ key: ex.id, title: ex.title, caption: ex.caption, onPress: () => fillPoints(ex.points) })),
        {
          key: 'direct',
          title: 'Прямая задача',
          caption: 'Из (100; 200) на 100 м под углом 36°52′12″ → (180; 260)',
          onPress: () => {
            setDir(DIRECT_EXAMPLE);
            setDirOut(null);
            setMode('direct');
          },
        },
      ],
    },
  ];

  const invErrors = inv && !inv.ok ? inv.errors : {};
  const dirErrors = dirOut && !dirOut.ok ? dirOut.errors : {};

  return (
    <ThemedView style={toolStyles.container}>
      <Stack.Screen options={{ title: 'Координаты', headerRight: () => <FillButton onPress={() => setSheetOpen(true)} /> }} />
      <ActionSheet visible={sheetOpen} groups={sheetGroups} onClose={() => setSheetOpen(false)} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={toolStyles.content}>
        <ToolBadge formula="X — на север, Y — на восток. d = √(ΔX² + ΔY²), α = arctan(ΔY / ΔX) с учётом четверти; площадь по Гауссу 2S = Σ Xᵢ·(Yᵢ₊₁ − Yᵢ₋₁)." />
        <SegmentedControl options={MODES} value={mode} onChange={setMode} accessibilityLabel="Задача" />

        {mode === 'inverse' ? (
          <View style={styles.table}>
            <View style={styles.tableHead}>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.numCol}>
                №
              </ThemedText>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.flex}>
                X, м
              </ThemedText>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.flex}>
                Y, м
              </ThemedText>
              <View style={styles.delCol} />
            </View>
            {rows.map((r, i) => {
              const ex = invErrors[`${i + 1}.x`];
              const ey = invErrors[`${i + 1}.y`];
              return (
                <View key={r.id} style={styles.rowBlock}>
                  <View style={styles.tableRow}>
                    <ThemedText type="smallBold" style={styles.numCol}>
                      {i + 1}
                    </ThemedText>
                    {(['x', 'y'] as const).map((k) => (
                      <TextInput
                        key={k}
                        accessibilityLabel={`Точка ${i + 1}, ${k.toUpperCase()}, метры`}
                        style={[
                          styles.cell,
                          { color: theme.text, backgroundColor: theme.backgroundElement },
                          (k === 'x' ? ex : ey) ? { borderColor: theme.danger, borderWidth: 1 } : null,
                        ]}
                        value={r[k]}
                        onChangeText={(v) => setCell(r.id, k, v)}
                        // Координаты бывают отрицательными: на iPhone в decimal-pad нет минуса.
                        keyboardType="numbers-and-punctuation"
                        returnKeyType="done"
                        placeholder={k === 'x' ? 'X' : 'Y'}
                        placeholderTextColor={theme.textSecondary}
                      />
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Удалить точку ${i + 1}`}
                      disabled={rows.length <= 2}
                      hitSlop={8}
                      onPress={() => removeRow(r.id)}
                      style={[styles.delCol, rows.length <= 2 && styles.disabled]}>
                      <Ionicons name="remove-circle" size={24} color={theme.danger} />
                    </Pressable>
                  </View>
                  {(ex || ey) && (
                    <ThemedText type="small" style={[styles.cellError, { color: theme.danger }]}>
                      {[ex, ey].filter(Boolean).join(' · ')}
                    </ThemedText>
                  )}
                </View>
              );
            })}
            <PressableScale accessibilityRole="button" onPress={addRow} style={styles.addRow}>
              <Ionicons name="add-circle" size={22} color={theme.tint} />
              <ThemedText type="smallBold" style={{ color: theme.tint }}>
                Добавить точку
              </ThemedText>
            </PressableScale>
            {inv && !inv.ok && inv.message && (
              <ThemedText type="small" style={{ color: theme.danger }}>
                {inv.message}
              </ThemedText>
            )}
          </View>
        ) : (
          <>
            <View style={styles.pair}>
              <View style={styles.flex}>
                <FormField field={DIRECT_FIELDS.x} value={dir.x} error={dirErrors.x} onChange={(v) => setDirValue('x', v)} />
              </View>
              <View style={styles.flex}>
                <FormField field={DIRECT_FIELDS.y} value={dir.y} error={dirErrors.y} onChange={(v) => setDirValue('y', v)} />
              </View>
            </View>
            <FormField field={DIRECT_FIELDS.length} value={dir.length} error={dirErrors.length} onChange={(v) => setDirValue('length', v)} />
            <FormField field={DIRECT_FIELDS.alpha} value={dir.alpha} error={dirErrors.alpha} onChange={(v) => setDirValue('alpha', v)} />
          </>
        )}

        <CalcButton onPress={calculate} />

        {mode === 'inverse' && inv?.ok && <InverseResult points={inv.points} r={inv.result} />}

        {mode === 'direct' && dirOut?.ok && (
          <>
            <ResultCard title={`X₂ = ${m3(dirOut.to.x)} м, Y₂ = ${m3(dirOut.to.y)} м`}>
              <ResultRow label="ΔX" value={`${m3(dirOut.to.x - dirOut.from.x)} м`} />
              <ResultRow label="ΔY" value={`${m3(dirOut.to.y - dirOut.from.y)} м`} />
              <ResultRow label="Угол" value={formatDms(dirOut.alpha)} sub={formatDeg(dirOut.alpha)} />
            </ResultCard>
            <StepsBlock steps={directSteps(dirOut.from, dirOut.length, dirOut.alpha, dirOut.to)} />
            <PdfButton
              build={(author) => {
                const date = new Date();
                return { html: coordinatesDirectReport({ ...dirOut, date, author }), fileName: toolReportFileName('Координаты', date) };
              }}
            />
          </>
        )}

        <Notes notes={COORDINATES_NOTES} />
      </ScrollView>
    </ThemedView>
  );
}

function InverseResult({ points, r }: { points: Point[]; r: PolygonResult }) {
  const polygon = r.area !== null && r.perimeter !== null;
  const first = r.sides[0];
  const warnings = crossingWarnings(r.crossings, points.length);
  return (
    <>
      <ResultCard
        tone={warnings.length > 0 ? 'warn' : 'info'}
        title={
          polygon
            ? `Площадь ${formatNumber(r.area!, 2)} м² = ${formatNumber(toHectares(r.area!), 4)} га`
            : `Длина ${m3(first.length)} м`
        }>
        {polygon && <ResultRow label="Периметр" value={`${m3(r.perimeter!)} м`} />}
        {warnings.map((w) => (
          <WarningLine key={w} text={w} />
        ))}
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sidesHead}>
          Стороны: длина и дирекционный угол
        </ThemedText>
        {r.sides.map((s) => (
          <ResultRow
            key={`${s.from}-${s.to}`}
            label={`${s.from}–${s.to} · ${m3(s.length)} м`}
            value={s.alpha === null ? 'точки совпадают' : formatDms(s.alpha)}
            sub={s.alpha === null ? undefined : formatDeg(s.alpha)}
          />
        ))}
      </ResultCard>
      <StepsBlock steps={inverseSteps(points, r)} />
      <PdfButton
        build={(author) => {
          const date = new Date();
          return { html: coordinatesInverseReport({ points, result: r, date, author }), fileName: toolReportFileName('Координаты', date) };
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: Spacing.three },
  table: { gap: Spacing.two },
  tableHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  rowBlock: { gap: 2 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  numCol: { width: 24, textAlign: 'center' },
  delCol: { width: 28, alignItems: 'center' },
  disabled: { opacity: 0.3 },
  // minWidth 0: в веб-версии поле ввода иначе шире колонки и выталкивает соседей.
  cell: { flex: 1, minWidth: 0, fontSize: 17, paddingVertical: 10, paddingHorizontal: Spacing.three - 2, borderRadius: 10 },
  cellError: { marginLeft: 24 + Spacing.two },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, alignSelf: 'flex-start', paddingVertical: Spacing.one },
  sidesHead: { marginTop: Spacing.one },
});
