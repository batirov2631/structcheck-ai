/**
 * Выбор времени или даты стандартным колёсиком/календарём телефона.
 * На iPhone — компактная кнопка, по нажатию открывается системный выбор.
 * На Android — кнопка, по нажатию открывается системный диалог.
 */

import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, useColorScheme } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

interface DateTimeFieldProps {
  mode: 'time' | 'date';
  value: Date;
  onChange: (value: Date) => void;
  /** Текст на кнопке (для Android), например '08:30' или '31.08.2026'. */
  displayValue: string;
  accessibilityLabel: string;
}

export function DateTimeField({
  mode,
  value,
  onChange,
  displayValue,
  accessibilityLabel,
}: DateTimeFieldProps) {
  const scheme = useColorScheme();
  const [isOpen, setIsOpen] = useState(false);

  if (Platform.OS === 'ios') {
    return (
      <DateTimePicker
        accessibilityLabel={accessibilityLabel}
        value={value}
        mode={mode}
        display="compact"
        locale="ru-RU"
        themeVariant={scheme === 'dark' ? 'dark' : 'light'}
        onValueChange={(_event, date) => onChange(date)}
      />
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={() => setIsOpen(true)}>
        <ThemedView type="backgroundSelected" style={styles.button}>
          <ThemedText type="smallBold">{displayValue}</ThemedText>
        </ThemedView>
      </Pressable>
      {isOpen && (
        <DateTimePicker
          value={value}
          mode={mode}
          is24Hour
          onValueChange={(_event, date) => {
            setIsOpen(false);
            onChange(date);
          }}
          onDismiss={() => setIsOpen(false)}
        />
      )}
    </>
  );
}

/** 510 минут → Date с 08:30 (дата не важна). */
export function minutesToDate(minutes: number): Date {
  return new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
}

/** Date → минуты от полуночи. */
export function dateToMinutes(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 8,
  },
});
