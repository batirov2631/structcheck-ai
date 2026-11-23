/**
 * Метка статуса документа: синяя «размещён в ЕГФНТД», зелёная «действует» или серая «статус уточняется».
 * BrokenFileBadge — красноватая «файл на сайте недоступен».
 */

import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isInForce, isPlaced, statusLabel, type NormDocument } from '@/norms/catalog';

export function StatusBadge({ doc }: { doc: Pick<NormDocument, 'status'> }) {
  const theme = useTheme();
  const inForce = isInForce(doc);
  const placed = isPlaced(doc);
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: inForce ? theme.success : placed ? theme.tint + '22' : theme.backgroundSelected },
      ]}>
      <ThemedText
        type="small"
        style={[styles.text, { color: inForce ? '#ffffff' : placed ? theme.tint : theme.textSecondary }]}>
        {statusLabel(doc)}
      </ThemedText>
    </View>
  );
}

export function BrokenFileBadge() {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: theme.danger + '22' }]}>
      <ThemedText type="small" style={[styles.text, { color: theme.danger }]}>
        файл на сайте недоступен
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    borderRadius: 999,
  },
  text: { fontSize: 12, lineHeight: 16 },
});
