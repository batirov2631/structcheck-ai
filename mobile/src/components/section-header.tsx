/**
 * Цветная шапка раздела (стиль «Чертёж»): заливка цветом раздела, тонкая сетка «кальки»,
 * скруглённый низ. Начинается от самого верха экрана (под часами), поэтому системную шапку
 * у таких вкладок прячем (headerShown: false).
 */

import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path } from 'react-native-svg';

import { ProfileButton } from '@/components/profile-button';
import { Radius, Spacing, type Section } from '@/constants/theme';
import { useContentWidth } from '@/hooks/use-content-width';
import { useTheme } from '@/hooks/use-theme';

const CELL = 26;
const GRID_HEIGHT = 420;

/** Цвет текста и значков на шапке раздела: на оранжевом — тёмно-синий, на остальных — белый. */
export function useSectionInk(section: Section): string {
  const theme = useTheme();
  return section === 'calc' ? theme.onCalc : '#FFFFFF';
}

/** Светлая ли шапка (тогда часы над ней тёмные). */
function isLightHeader(ink: string): boolean {
  return ink.toUpperCase() !== '#FFFFFF';
}

export function SectionHeader({ section, children }: { section: Section; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const width = useContentWidth();
  const ink = useSectionInk(section);

  // Часы и заряд над цветной шапкой: светлые на бирюзе, синем, фиолетовом; тёмные на оранжевом.
  // Вкладки остаются в памяти, поэтому стиль ставим при каждом открытии экрана, а уходя — возвращаем.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(isLightHeader(ink) ? 'dark' : 'light', true);
      return () => setStatusBarStyle('auto', true);
    }, [ink]),
  );

  let grid = '';
  for (let y = CELL; y < GRID_HEIGHT; y += CELL) grid += `M0 ${y}H${width}`;
  for (let x = CELL; x < width; x += CELL) grid += `M${x} 0V${GRID_HEIGHT}`;

  return (
    <View style={[styles.header, { backgroundColor: theme[section], paddingTop: insets.top + Spacing.three }]}>
      <Svg width={width} height={GRID_HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
        <G stroke={ink} strokeOpacity={isLightHeader(ink) ? 0.12 : 0.09} strokeWidth={1}>
          <Path d={grid} />
        </G>
      </Svg>
      {/* Аватарка — вход в профиль (временно, до перехода экрана на крупный заголовок iOS). */}
      <View style={[styles.profile, { top: insets.top + Spacing.three }]}>
        <ProfileButton />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { position: 'absolute', right: 20, zIndex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: Radius.header,
    borderBottomRightRadius: Radius.header,
    overflow: 'hidden',
    gap: Spacing.three,
  },
});
