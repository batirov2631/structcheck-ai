/**
 * Поле формы расчёта: число (с единицей) или выбор. Ошибка — красная рамка и текст;
 * распознано по фото — оранжевая рамка и «распознано по фото — проверьте».
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, TextInput, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { FieldDef } from '@/calculators/types';
import type { PhotoStatus } from '@/photo/apply';

export function FormField({
  field,
  value,
  error,
  photo,
  onChange,
}: {
  field: FieldDef;
  value: string;
  error?: string;
  /** Пометка распознавания по фото. */
  photo?: PhotoStatus;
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
  const border = error
    ? { borderColor: theme.danger, borderWidth: 1 }
    : photo === 'filled'
      ? { borderColor: theme.accent, borderWidth: 2 }
      : null;

  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {field.label}
      </ThemedText>
      <View style={[styles.inputRow, { backgroundColor: theme.backgroundElement }, border]}>
        <TextInput
          accessibilityLabel={field.unit ? `${field.label}, ${field.unit}` : field.label}
          accessibilityHint={photo === 'filled' ? 'Распознано по фото, проверьте значение' : undefined}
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
      ) : photo === 'filled' ? (
        <View style={styles.photoMark}>
          <Ionicons name="camera" size={13} color={theme.accentText} />
          <ThemedText type="small" style={{ color: theme.accentText }}>
            распознано по фото — проверьте
          </ThemedText>
        </View>
      ) : photo === 'unsure' ? (
        <ThemedText type="small" style={{ color: theme.accentText }}>
          не удалось уверенно распознать — введите вручную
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
  field: { gap: Spacing.one },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
  },
  input: { flex: 1, fontSize: 18, paddingVertical: Spacing.three },
  photoMark: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
