/**
 * Выбор одного варианта из нескольких: ряд кнопок, выбранная подсвечена.
 */

import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface ChoiceChipsProps<T extends string | number> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Растянуть кнопки на всю ширину поровну. */
  stretch?: boolean;
}

export function ChoiceChips<T extends string | number>({
  options,
  value,
  onChange,
  stretch = false,
}: ChoiceChipsProps<T>) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [
              styles.chip,
              stretch && styles.stretch,
              { backgroundColor: selected ? theme.primary : theme.backgroundSelected },
              pressed && styles.pressed,
            ]}>
            <ThemedText
              type="smallBold"
              style={[styles.label, { color: selected ? '#ffffff' : theme.text }]}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
    alignItems: 'center',
  },
  stretch: { flexGrow: 1, flexBasis: 0 },
  label: { textAlign: 'center' },
  pressed: { opacity: 0.6 },
});
