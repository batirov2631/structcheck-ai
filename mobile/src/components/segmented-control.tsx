/**
 * Переключатель-сегмент в стиле iOS: серая дорожка, выбранный сегмент — белый (в тёмной теме — серый)
 * с лёгкой тенью.
 */

import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface SegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

export function SegmentedControl<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentedControlProps<T>) {
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={[styles.track, { backgroundColor: theme.fill }]}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              haptic.light();
              onChange(o.value);
            }}
            style={[styles.segment, selected && [styles.selected, { backgroundColor: dark ? '#636366' : '#FFFFFF' }]]}>
            <ThemedText style={[styles.label, selected && styles.labelSelected]}>{o.label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: 9, padding: 2, height: 34 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 7 },
  selected:
    Platform.OS === 'web'
      ? { boxShadow: '0 3px 8px rgba(0, 0, 0, 0.12), 0 1px 1px rgba(0, 0, 0, 0.04)' }
      : { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '500' },
  labelSelected: { fontWeight: '600' },
});
