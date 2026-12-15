/**
 * Крупная цветная карточка главного действия («Проверить балку», «Спросить ИИ», «Фото в PDF»).
 * Ровная заливка без градиента и свечения, белый текст (цвета — HeroColors, контраст ≥ 4,5 : 1).
 * large — во всю ширину; compact — половина строки (две карточки рядом, см. HeroRow).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { IconName } from '@/components/ios-list';
import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { haptic } from '@/hooks/haptics';

/** Контур сечения двутавра в системе 128×128. */
const BEAM_PATH = 'M23.75 27.5H91.25V39.5H63.75V80.5H91.25V92.5H23.75V80.5H51.25V39.5H23.75Z';

/** Значок двутавра, белый. */
export function BeamIcon({ size = 26, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="19 21 77 77">
      <Path d={BEAM_PATH} fill={color} />
    </Svg>
  );
}

interface HeroCardProps {
  title: string;
  subtitle: string;
  /** Заливка карточки (HeroColors.*). */
  color: string;
  /** Значок Ionicons или 'beam' — двутавр. */
  icon: IconName | 'beam';
  onPress: () => void;
  size?: 'large' | 'compact';
  accessibilityLabel?: string;
}

export function HeroCard({ title, subtitle, color, icon, onPress, size = 'large', accessibilityLabel }: HeroCardProps) {
  const large = size === 'large';
  const iconSize = large ? 28 : 24;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${title}. ${subtitle}`}
      onPress={() => {
        haptic.tick();
        onPress();
      }}
      style={[styles.card, large ? styles.large : styles.compact, { backgroundColor: color }]}>
      <View style={styles.top}>
        <View style={[styles.badge, large ? styles.badgeLarge : styles.badgeCompact]}>
          {icon === 'beam' ? <BeamIcon size={iconSize} /> : <Ionicons name={icon} size={iconSize} color="#FFFFFF" />}
        </View>
        <Ionicons name="arrow-forward" size={20} color="#FFFFFF" style={styles.arrow} />
      </View>
      <View style={styles.texts}>
        <ThemedText style={[styles.title, large ? styles.titleLarge : styles.titleCompact]}>{title}</ThemedText>
        <ThemedText style={styles.subtitle}>{subtitle}</ThemedText>
      </View>
    </PressableScale>
  );
}

/** Две карточки compact рядом (на узком экране — по половине ширины). */
export function HeroRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16, gap: 14, justifyContent: 'space-between' },
  large: {},
  compact: { flex: 1, minHeight: 150, flexBasis: 0 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  badge: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' },
  badgeLarge: { width: 48, height: 48, borderRadius: 12 },
  badgeCompact: { width: 42, height: 42, borderRadius: 11 },
  arrow: { opacity: 0.9 },
  texts: { gap: 3 },
  title: { color: '#FFFFFF', fontWeight: '700' },
  titleLarge: { fontSize: 22, lineHeight: 28 },
  titleCompact: { fontSize: 18, lineHeight: 23 },
  subtitle: { color: '#FFFFFF', fontSize: 15, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 12 },
});
