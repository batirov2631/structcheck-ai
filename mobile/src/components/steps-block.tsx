/**
 * Сворачиваемый блок «Как посчитано»: шаги расчёта — формула в общем виде,
 * с подставленными числами и итог с единицами. По умолчанию свёрнут.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormulaView } from '@/components/formula-view';
import { FadeInItem } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatNumber } from '@/calculators/engine';
import type { CalcStep } from '@/calculators/formula';

export function StepsBlock({ steps }: { steps: CalcStep[] }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={styles.header}>
        <Ionicons name="list-outline" size={20} color={theme.tint} />
        <ThemedText type="smallBold" style={styles.headerText}>
          Как посчитано
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {steps.length} {steps.length === 1 ? 'шаг' : steps.length < 5 ? 'шага' : 'шагов'}
        </ThemedText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textSecondary} />
      </Pressable>

      {open &&
        steps.map((s, i) => (
          <FadeInItem key={i} index={i} style={[styles.step, { borderTopColor: theme.border }]}>
            <View style={styles.stepTitleRow}>
              <View style={[styles.badge, { backgroundColor: theme.tint }]}>
                <ThemedText style={styles.badgeText}>{i + 1}</ThemedText>
              </View>
              <ThemedText type="smallBold" style={styles.stepTitle}>
                {s.title}
              </ThemedText>
            </View>
            <FormulaView formula={s.formula} color={theme.textSecondary} />
            <FormulaView formula={s.substituted} />
            <ThemedText type="smallBold" style={[styles.result, { color: theme.tint }]}>
              = {formatNumber(s.value, s.digits ?? 3)}
              {s.unit ? ` ${s.unit}` : ''}
            </ThemedText>
          </FadeInItem>
        ))}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three },
  headerText: { flex: 1, fontSize: 16 },
  step: {
    gap: Spacing.one + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stepTitleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  badge: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#ffffff', fontSize: 12, lineHeight: 16, fontWeight: 700 },
  stepTitle: { flex: 1 },
  result: { fontSize: 17 },
});
