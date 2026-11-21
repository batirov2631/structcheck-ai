/**
 * Ввод PIN-кода: заголовок, 4 кружка и своя цифровая клавиатура 3×4
 * (системная клавиатура iPhone не появляется — полей ввода здесь нет).
 *
 * onComplete получает 4 цифры и возвращает true (код принят) или false
 * (неверно: кружки краснеют и трясутся, поле очищается).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { GlassSurface } from '@/components/glass-surface';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PIN_LENGTH } from '@/security/pin';

interface PinPadProps {
  title: string;
  /** Подсказка или ошибка под кружками, например «Неверный код». */
  message?: string | null;
  onComplete: (pin: string) => boolean | Promise<boolean>;
}

type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'del' | 'empty';

const ROWS: Key[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['empty', '0', 'del'],
];

export function PinPad({ title, message, onComplete }: PinPadProps) {
  const theme = useTheme();
  const [digits, setDigits] = useState('');
  const [isError, setIsError] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [shake] = useState(() => new Animated.Value(0));

  function runShake(done: () => void) {
    const step = (toValue: number) =>
      Animated.timing(shake, { toValue, duration: 50, useNativeDriver: true });
    Animated.sequence([step(12), step(-12), step(9), step(-9), step(4), step(0)]).start(done);
  }

  async function press(key: Key) {
    if (isBusy || key === 'empty') return;

    if (key === 'del') {
      setIsError(false);
      setDigits((d) => d.slice(0, -1));
      return;
    }

    if (digits.length >= PIN_LENGTH) return;
    const next = digits + key;
    setIsError(false);
    setDigits(next);
    if (next.length < PIN_LENGTH) return;

    setIsBusy(true);
    const ok = await onComplete(next);
    if (ok) {
      setDigits('');
      setIsBusy(false);
      return;
    }
    setIsError(true);
    runShake(() => {
      setDigits('');
      setIsBusy(false);
    });
  }

  const dotColor = isError ? theme.danger : theme.text;

  return (
    <View style={styles.container}>
      <ThemedText style={styles.title}>{title}</ThemedText>

      <Animated.View
        style={[styles.dots, { transform: [{ translateX: shake }] }]}
        accessibilityLabel={`Введено цифр: ${digits.length} из ${PIN_LENGTH}`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { borderColor: dotColor },
              i < digits.length && { backgroundColor: dotColor },
            ]}
          />
        ))}
      </Animated.View>

      <ThemedText
        type="small"
        style={[styles.message, { color: isError ? theme.danger : theme.textSecondary }]}>
        {message ?? ' '}
      </ThemedText>

      <View style={styles.keypad}>
        {ROWS.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((key) => (
              <PadKey key={key} keyName={key} onPress={() => press(key)} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function PadKey({ keyName, onPress }: { keyName: Key; onPress: () => void }) {
  const theme = useTheme();

  if (keyName === 'empty') return <View style={styles.key} />;

  if (keyName === 'del') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Стереть"
        onPress={onPress}
        style={({ pressed }) => [styles.key, pressed && styles.pressedIcon]}>
        <Ionicons name="backspace-outline" size={30} color={theme.text} />
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={keyName}
      onPress={onPress}
      style={({ pressed }) => [styles.key, pressed && styles.pressedKey]}>
      {/* Круглая стеклянная кнопка (на iOS 26 — «жидкое стекло», реагирует на касание). */}
      <GlassSurface interactive bordered style={styles.keyGlass}>
        <ThemedText style={styles.keyText}>{keyName}</ThemedText>
      </GlassSurface>
    </Pressable>
  );
}

const KEY_SIZE = 76;
const KEY_GAP = 24;

const styles = StyleSheet.create({
  container: { alignItems: 'center' },
  title: { fontSize: 20, lineHeight: 28, fontWeight: 600, textAlign: 'center' },
  dots: {
    flexDirection: 'row',
    gap: Spacing.four,
    marginTop: Spacing.four,
  },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  message: {
    textAlign: 'center',
    minHeight: 40,
    marginTop: Spacing.three,
    marginBottom: Spacing.three,
  },
  keypad: { gap: Spacing.three + 2 },
  row: { flexDirection: 'row', gap: KEY_GAP },
  key: {
    width: KEY_SIZE,
    height: KEY_SIZE,
    borderRadius: KEY_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyGlass: {
    width: KEY_SIZE,
    height: KEY_SIZE,
    borderRadius: KEY_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedKey: { opacity: 0.6 },
  keyText: { fontSize: 32, lineHeight: 38, fontWeight: 400 },
  pressedIcon: { opacity: 0.4 },
});
