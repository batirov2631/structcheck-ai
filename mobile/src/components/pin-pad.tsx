/**
 * Ввод PIN-кода: 4 точки и цифровая клавиатура.
 * Когда введены 4 цифры, вызывает onComplete и очищает поле.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PIN_LENGTH } from '@/security/pin';

interface PinPadProps {
  title: string;
  /** Сообщение под заголовком, например «Неверный код». */
  message?: string | null;
  /** Блокировать клавиши, пока идёт проверка. */
  disabled?: boolean;
  onComplete: (pin: string) => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export function PinPad({ title, message, disabled = false, onComplete }: PinPadProps) {
  const theme = useTheme();
  const [digits, setDigits] = useState('');

  function press(key: (typeof KEYS)[number]) {
    if (disabled) return;
    if (key === 'del') {
      setDigits((d) => d.slice(0, -1));
      return;
    }
    const next = digits + key;
    if (next.length < PIN_LENGTH) {
      setDigits(next);
      return;
    }
    setDigits('');
    onComplete(next);
  }

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold" style={styles.title}>
        {title}
      </ThemedText>

      <View style={styles.dots} accessibilityLabel={`Введено цифр: ${digits.length} из ${PIN_LENGTH}`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { borderColor: theme.text },
              i < digits.length && { backgroundColor: theme.text },
            ]}
          />
        ))}
      </View>

      <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
        {message ?? ' '}
      </ThemedText>

      <View style={styles.keys}>
        {KEYS.map((key, i) =>
          key === '' ? (
            <View key={i} style={styles.key} />
          ) : (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={key === 'del' ? 'Стереть' : key}
              disabled={disabled}
              onPress={() => press(key)}
              style={({ pressed }) => pressed && styles.pressed}>
              <ThemedView type={key === 'del' ? 'background' : 'backgroundElement'} style={styles.key}>
                <ThemedText style={styles.keyText}>{key === 'del' ? '⌫' : key}</ThemedText>
              </ThemedView>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

const KEY_SIZE = 72;

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: Spacing.three },
  title: { fontSize: 20, lineHeight: 28, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: Spacing.three },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  message: { textAlign: 'center', minHeight: 20 },
  keys: {
    width: KEY_SIZE * 3 + Spacing.four * 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.four,
    rowGap: Spacing.three,
  },
  key: {
    width: KEY_SIZE,
    height: KEY_SIZE,
    borderRadius: KEY_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: 28, lineHeight: 34 },
  pressed: { opacity: 0.5 },
});
