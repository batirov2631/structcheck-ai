/**
 * «Расчёт лестницы» — инструмент Школы архитектуры и дизайна (учебный расчёт по формуле Блонделя).
 * Считает код (core/stairs) по кнопке «Рассчитать»; поменяли поле — результат скрывается.
 */

import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ActionSheet, type SheetGroup } from '@/components/action-sheet';
import { FormField } from '@/components/number-field';
import { StepsBlock } from '@/components/steps-block';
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
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { formatNumber, parseNumber } from '@/calculators/engine';
import type { NumberField } from '@/calculators/types';
import { blondelText, calcStairs, DEFAULT_RISER, slopeRatioText, STAIRS_EXAMPLE, type StairsOutcome } from '@/core/stairs/stairs';
import { riserWarning, STAIRS_NOTES, stairsReport } from '@/report/school-tools-report';
import { toolReportFileName } from '@/report/tool-report';

type Key = 'floorHeight' | 'riserMin' | 'riserMax';

const FIELDS: Record<Key, NumberField> = {
  floorHeight: { kind: 'number', key: 'floorHeight', label: 'Высота этажа H', unit: 'мм', hint: 'От пола до пола следующего этажа' },
  riserMin: { kind: 'number', key: 'riserMin', label: 'Высота ступени, от', unit: 'мм' },
  riserMax: { kind: 'number', key: 'riserMax', label: 'до', unit: 'мм' },
};

const EMPTY = { floorHeight: '', riserMin: String(DEFAULT_RISER.min), riserMax: String(DEFAULT_RISER.max) };

export default function StairsScreen() {
  const [values, setValues] = useState<Record<Key, string>>(EMPTY);
  const [outcome, setOutcome] = useState<StairsOutcome | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Снимок ввода на момент расчёта — для PDF.
  const [calculated, setCalculated] = useState({ floorHeight: 0, riserMin: 0, riserMax: 0 });

  function set(key: Key, v: string) {
    setValues((s) => ({ ...s, [key]: v }));
    setOutcome(null);
  }

  function calculate() {
    const input = {
      floorHeight: parseNumber(values.floorHeight),
      riserMin: parseNumber(values.riserMin),
      riserMax: parseNumber(values.riserMax),
    };
    const r = calcStairs(input);
    setOutcome(r);
    setCalculated(input);
    if (r.ok) haptic.success();
    else haptic.error();
  }

  const sheetGroups: SheetGroup[] = [
    {
      title: 'Примеры',
      items: [
        {
          key: 'floor-3000',
          title: 'Этаж 3000 мм',
          caption: '18 подъёмов по 166,7 мм, проступь ≈ 296,7 мм, уклон ≈ 29,3°',
          onPress: () => {
            setValues(STAIRS_EXAMPLE);
            setOutcome(null);
          },
        },
      ],
    },
  ];

  const errors = outcome && !outcome.ok ? outcome.errors : {};
  const r = outcome?.ok ? outcome.result : null;
  const warn = r ? riserWarning(r, calculated.riserMin, calculated.riserMax) : null;

  return (
    <ThemedView style={toolStyles.container}>
      <Stack.Screen options={{ title: 'Лестница', headerRight: () => <FillButton onPress={() => setSheetOpen(true)} /> }} />
      <ActionSheet visible={sheetOpen} groups={sheetGroups} onClose={() => setSheetOpen(false)} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={toolStyles.content}>
        <ToolBadge formula="Формула Блонделя: 2h + b = 630 мм (допустимо 600–640). Число подъёмов — наименьшее, при котором h не больше верхней границы." />

        <FormField field={FIELDS.floorHeight} value={values.floorHeight} error={errors.floorHeight} onChange={(v) => set('floorHeight', v)} />
        <View style={styles.pair}>
          <View style={styles.flex}>
            <FormField field={FIELDS.riserMin} value={values.riserMin} error={errors.riserMin} onChange={(v) => set('riserMin', v)} />
          </View>
          <View style={styles.flex}>
            <FormField field={FIELDS.riserMax} value={values.riserMax} error={errors.riserMax} onChange={(v) => set('riserMax', v)} />
          </View>
        </View>

        <CalcButton onPress={calculate} />

        {r && (
          <>
            <ResultCard title={`${r.risers} подъёмов по ${formatNumber(r.h, 1)} мм`}>
              <ResultRow label="Ширина проступи b" value={`${formatNumber(r.b, 1)} мм`} />
              <ResultRow
                label="Формула Блонделя"
                value={blondelText(r).replace(/ — .*/, '')}
                sub={r.blondelOk ? `в допуске 600–640` : `вне допуска 600–640`}
                tone={r.blondelOk ? 'ok' : 'fail'}
              />
              <ResultRow label="Проекция марша" value={`${formatNumber(r.projection, 1)} мм`} sub={`${r.treads} проступей`} />
              <ResultRow label="Уклон" value={`${formatNumber(r.slopeDeg, 1)}°`} sub={slopeRatioText(r.slopeRatio)} />
              {warn && <WarningLine text={warn} />}
            </ResultCard>
            <StepsBlock steps={r.steps} />
            <PdfButton
              build={(author) => {
                const date = new Date();
                return {
                  html: stairsReport({ ...calculated, result: r, date, author }),
                  fileName: toolReportFileName('Лестница', date),
                };
              }}
            />
          </>
        )}

        <Notes notes={STAIRS_NOTES} />
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: Spacing.three },
});
