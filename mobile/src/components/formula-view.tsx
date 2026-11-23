/**
 * Формула на экране: текст и дроби «этажом» (числитель над чертой, знаменатель под ней).
 * Для VoiceOver — та же формула одной строкой («(q · L²) / 8»).
 */

import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { formulaToText, isFraction, type Formula } from '@/calculators/formula';

interface FormulaViewProps {
  formula: Formula;
  /** Размер шрифта: обычная формула — 16, внутри дроби — чуть меньше. */
  size?: number;
  color?: string;
  bold?: boolean;
}

export function FormulaView({ formula, size = 16, color, bold = false }: FormulaViewProps) {
  return (
    <View style={styles.row} accessible accessibilityLabel={formulaToText(formula)}>
      <Parts formula={formula} size={size} color={color} bold={bold} />
    </View>
  );
}

function Parts({ formula, size, color, bold }: Required<Omit<FormulaViewProps, 'color'>> & { color?: string }) {
  const theme = useTheme();
  const textColor = color ?? theme.text;
  return (
    <>
      {formula.map((part, i) =>
        isFraction(part) ? (
          <View key={i} style={styles.fraction}>
            <View style={styles.row}>
              <Parts formula={part.frac[0]} size={size * 0.92} color={color} bold={bold} />
            </View>
            <View style={[styles.bar, { backgroundColor: textColor }]} />
            <View style={styles.row}>
              <Parts formula={part.frac[1]} size={size * 0.92} color={color} bold={bold} />
            </View>
          </View>
        ) : (
          <ThemedText
            key={i}
            style={{ fontSize: size, lineHeight: size * 1.3, color: textColor, fontWeight: bold ? 600 : 400 }}>
            {part}
          </ThemedText>
        ),
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  fraction: { alignItems: 'center', marginHorizontal: 3 },
  bar: { alignSelf: 'stretch', height: 1.2, marginVertical: 1, minWidth: 14 },
});
