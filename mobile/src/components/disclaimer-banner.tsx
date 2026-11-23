/**
 * Плашка-предупреждение (например, meta.disclaimer из памятки по оформлению).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function DisclaimerBanner({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.banner, { borderColor: theme.tint, backgroundColor: theme.backgroundElement }]}>
      <Ionicons name="information-circle-outline" size={22} color={theme.tint} />
      <ThemedText type="small" style={styles.text}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 14,
    borderWidth: 1,
  },
  text: { flex: 1 },
});
