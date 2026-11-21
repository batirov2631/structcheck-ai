/**
 * Строка-кнопка для экранов выбора (школа, группа, курс).
 * Появляется плавно (index — порядок в списке) и слегка сжимается при нажатии.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface ChoiceRowProps {
  title: string;
  subtitle?: string;
  disabled?: boolean;
  /** Порядок в списке — для плавного появления «лесенкой». */
  index?: number;
  onPress: () => void;
}

export function ChoiceRow({ title, subtitle, disabled, index = 0, onPress }: ChoiceRowProps) {
  const theme = useTheme();
  return (
    <FadeInItem index={index}>
      <PressableScale accessibilityRole="button" disabled={disabled} onPress={onPress}>
        <ThemedView type="backgroundElement" style={[styles.row, { borderColor: theme.border }]}>
          <View style={styles.texts}>
            <ThemedText type="smallBold" style={styles.title}>
              {title}
            </ThemedText>
            {subtitle && (
              <ThemedText type="small" themeColor="textSecondary">
                {subtitle}
              </ThemedText>
            )}
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
        </ThemedView>
      </PressableScale>
    </FadeInItem>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  texts: { flex: 1, gap: 2 },
  title: { fontSize: 18, lineHeight: 24 },
});
