/**
 * Метка статуса документа: зелёная «действует» или серая «статус уточняется».
 */

import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isInForce, statusLabel, type NormDocument } from '@/norms/catalog';

export function StatusBadge({ doc }: { doc: Pick<NormDocument, 'status'> }) {
  const theme = useTheme();
  const inForce = isInForce(doc);
  return (
    <View
      style={[styles.badge, { backgroundColor: inForce ? theme.success : theme.backgroundSelected }]}>
      <ThemedText
        type="small"
        style={[styles.text, { color: inForce ? '#ffffff' : theme.textSecondary }]}>
        {statusLabel(doc)}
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
