/**
 * Плавающая стеклянная кнопка над нижней панелью вкладок (например, «＋ Пара»).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import { GlassSurface } from '@/components/glass-surface';
import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useTheme } from '@/hooks/use-theme';

interface GlassFabProps {
  label: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  accessibilityLabel?: string;
}

export function GlassFab({ label, icon = 'add', onPress, accessibilityLabel }: GlassFabProps) {
  const theme = useTheme();
  const tabBarHeight = useTabBarHeight();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      scaleTo={0.94}
      style={[styles.wrap, { bottom: tabBarHeight + Spacing.three }]}>
      <GlassSurface interactive bordered style={styles.fab}>
        <Ionicons name={icon} size={22} color={theme.tint} />
        <ThemedText type="smallBold" style={[styles.label, { color: theme.tint }]}>
          {label}
        </ThemedText>
      </GlassSurface>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: Spacing.three,
    borderRadius: Radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.three - 2,
    paddingHorizontal: Spacing.three + 2,
    borderRadius: Radius.pill,
  },
  label: { fontSize: 16 },
});
