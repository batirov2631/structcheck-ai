/**
 * Поле поиска в стиле iOS: серая заливка, лупа слева, крестик «очистить» справа.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { SYSTEM_FONT } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  accessibilityLabel: string;
}

export function SearchField({ value, onChangeText, placeholder, accessibilityLabel }: SearchFieldProps) {
  const theme = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: theme.fill }]}>
      <Ionicons name="search" size={18} color={theme.textSecondary} />
      <TextInput
        style={[styles.input, { color: theme.text }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="never"
        accessibilityLabel={accessibilityLabel}
      />
      {value !== '' && (
        <Pressable accessibilityRole="button" accessibilityLabel="Очистить поиск" hitSlop={10} onPress={() => onChangeText('')}>
          <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: 10, minHeight: 38 },
  input: { flex: 1, fontSize: 17, paddingVertical: 8, fontFamily: SYSTEM_FONT, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
});
