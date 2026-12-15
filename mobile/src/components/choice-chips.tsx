/**
 * Выбор одного варианта из нескольких.
 *  - stretch: переключатель-сегмент iOS на всю ширину (серая дорожка, выбранный — белый);
 *  - иначе: ряд «чипов», выбранный — синий, остальные — серые; переносятся на новую строку.
 */

import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

interface ChoiceChipsProps<T extends string | number> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Растянуть на всю ширину поровну (переключатель-сегмент). */
  stretch?: boolean;
}

export function ChoiceChips<T extends string | number>({
  options,
  value,
  onChange,
  stretch = false,
}: ChoiceChipsProps<T>) {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';

  if (stretch) {
    return (
      <View style={[styles.track, { backgroundColor: theme.fill }]}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(o.value)}
              style={[styles.segment, selected && [styles.segmentSelected, { backgroundColor: dark ? '#636366' : '#FFFFFF' }]]}>
              <ThemedText
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.segmentLabel, selected && styles.segmentLabelSelected]}>
                {o.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    );
  }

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
              { backgroundColor: selected ? theme.primary : theme.fill },
              pressed && styles.pressed,
            ]}>
            <ThemedText
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[styles.label, { color: selected ? '#FFFFFF' : theme.text }]}>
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
  chip: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center' },
  label: { textAlign: 'center', fontSize: 15, lineHeight: 20, fontWeight: '500' },
  pressed: { opacity: 0.6 },
  track: { flexDirection: 'row', borderRadius: 9, padding: 2, minHeight: 34 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 7, paddingHorizontal: 6, paddingVertical: 5 },
  segmentSelected:
    Platform.OS === 'web'
      ? { boxShadow: '0 3px 8px rgba(0, 0, 0, 0.12), 0 1px 1px rgba(0, 0, 0, 0.04)' }
      : { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segmentLabel: { fontSize: 14, lineHeight: 18, fontWeight: '500', textAlign: 'center' },
  segmentLabelSelected: { fontWeight: '600' },
});
