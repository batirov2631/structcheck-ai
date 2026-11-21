import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatOutput, initialInputs, runCalculator } from '@/calculators/engine';
import { findCalculator } from '@/calculators/registry';
import type { CalculatorDef, FieldDef } from '@/calculators/types';

/** Общий экран калькулятора: поля по описанию, результат пересчитывается при вводе. */
export default function CalculatorScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const calc = id ? findCalculator(id) : undefined;

  if (!calc) {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Расчёт не найден.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }
  // key — чтобы при переходе к другому калькулятору поля начинались заново.
  return <Calculator key={calc.id} calc={calc} />;
}

function Calculator({ calc }: { calc: CalculatorDef }) {
  const theme = useTheme();
  const [inputs, setInputs] = useState<Record<string, string>>(() => initialInputs(calc));
  // Ошибку поля показываем, только когда в него уже что-то вводили, — не пугаем пустой формой.
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const result = runCalculator(calc, inputs);

  function setValue(key: string, value: string) {
    setInputs((s) => ({ ...s, [key]: value }));
    setTouched((s) => ({ ...s, [key]: true }));
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: calc.title }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}>
        <ThemedText type="smallBold" style={styles.title}>
          {calc.title}
        </ThemedText>
        {calc.formula && (
          <ThemedView type="backgroundElement" style={styles.formula}>
            <ThemedText type="small">{calc.formula}</ThemedText>
          </ThemedView>
        )}

        {calc.fields.map((field) => (
          <Field
            key={field.key}
            field={field}
            value={inputs[field.key] ?? ''}
            error={touched[field.key] ? result.fieldErrors[field.key] : undefined}
            onChange={(v) => setValue(field.key, v)}
          />
        ))}

        <ThemedView type="backgroundElement" style={[styles.result, { borderColor: theme.tint }]}>
          <ThemedText type="smallBold" style={styles.resultTitle}>
            Результат
          </ThemedText>
          {result.values ? (
            calc.outputs.map((out) => (
              <View key={out.key} style={styles.resultRow}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                  {out.label}
                </ThemedText>
                <ThemedText type="smallBold" style={styles.resultValue} selectable>
                  {formatOutput(out, result.values![out.key])}
                </ThemedText>
              </View>
            ))
          ) : (
            <ThemedText
              type="small"
              style={{ color: result.error ? theme.danger : theme.textSecondary }}>
              {result.error ?? 'Заполните все поля — результат появится здесь.'}
            </ThemedText>
          )}
        </ThemedView>

        {calc.notes?.map((n) => (
          <ThemedText key={n} type="small" themeColor="textSecondary">
            {n}
          </ThemedText>
        ))}
        <ThemedText type="small" themeColor="textSecondary" style={styles.disclaimer}>
          Предварительный расчёт, не заменяет проверку инженером.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

function Field({
  field,
  value,
  error,
  onChange,
}: {
  field: FieldDef;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const theme = useTheme();

  if (field.kind === 'choice') {
    return (
      <View style={styles.field}>
        <ThemedText type="small" themeColor="textSecondary">
          {field.label}
        </ThemedText>
        <ChoiceChips options={field.options} value={value} onChange={onChange} />
      </View>
    );
  }

  const allowsMinus = field.range === 'any';
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {field.label}
      </ThemedText>
      <View
        style={[
          styles.inputRow,
          { backgroundColor: theme.backgroundElement },
          error && { borderColor: theme.danger, borderWidth: 1 },
        ]}>
        <TextInput
          accessibilityLabel={field.unit ? `${field.label}, ${field.unit}` : field.label}
          style={[styles.input, { color: theme.text }]}
          value={value}
          onChangeText={onChange}
          // На iPhone в decimal-pad нет минуса — для полей, где он нужен, обычная цифровая клавиатура.
          keyboardType={allowsMinus ? 'numbers-and-punctuation' : 'decimal-pad'}
          placeholder="0"
          placeholderTextColor={theme.textSecondary}
          returnKeyType="done"
        />
        {field.unit && (
          <ThemedText type="smallBold" themeColor="textSecondary">
            {field.unit}
          </ThemedText>
        )}
      </View>
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : (
        field.hint && (
          <ThemedText type="small" themeColor="textSecondary">
            {field.hint}
          </ThemedText>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
  title: { fontSize: 20, lineHeight: 28 },
  formula: { padding: Spacing.three, borderRadius: 12 },
  field: { gap: Spacing.one },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
  },
  input: { flex: 1, fontSize: 18, paddingVertical: Spacing.three },
  result: { padding: Spacing.three, borderRadius: 12, borderWidth: 1, gap: Spacing.two },
  resultTitle: { fontSize: 16 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  resultValue: { fontSize: 17 },
  flex: { flex: 1 },
  disclaimer: { fontStyle: 'italic' },
});
