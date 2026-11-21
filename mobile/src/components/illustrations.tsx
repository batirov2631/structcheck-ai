/**
 * Иллюстрации пустых экранов — в стиле иконок разделов (линия, скругления,
 * оранжевый акцент), только крупнее. Цвета берутся из темы — светлая и тёмная читаются.
 *
 *  EmptyLessonsArt   — «Пар сегодня нет»: чистый лист календаря и кружка
 *  NoDeadlinesArt    — «Дедлайнов нет»: флажок с галочкой
 *  NothingFoundArt   — «Ничего не найдено»: лупа над чертежом
 */

import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface ArtProps {
  width?: number;
}

function usePalette() {
  const t = useTheme();
  return {
    line: t.tint,
    soft: t.tint,
    accent: t.accent,
    paper: t.backgroundElement,
    muted: t.textSecondary,
  };
}

const W = 2.2; // толщина линии иллюстраций

export function EmptyLessonsArt({ width = 160 }: ArtProps) {
  const c = usePalette();
  const s = { stroke: c.line, strokeWidth: W, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={width} height={(width * 3) / 4} viewBox="0 0 160 120">
      <Ellipse cx={80} cy={64} rx={68} ry={46} fill={c.soft} fillOpacity={0.1} />
      {/* Лист календаря */}
      <Rect x={34} y={26} width={64} height={70} rx={10} fill={c.paper} {...s} />
      <Line x1={34} y1={44} x2={98} y2={44} {...s} />
      <Line x1={50} y1={20} x2={50} y2={32} {...s} />
      <Line x1={82} y1={20} x2={82} y2={32} {...s} />
      <Line x1={46} y1={58} x2={86} y2={58} {...s} stroke={c.muted} strokeOpacity={0.35} />
      <Line x1={46} y1={70} x2={76} y2={70} {...s} stroke={c.muted} strokeOpacity={0.35} />
      <Line x1={46} y1={82} x2={82} y2={82} {...s} stroke={c.muted} strokeOpacity={0.35} />
      {/* Кружка */}
      <Path d="M104 70 H128 V92 A8 8 0 0 1 120 100 H112 A8 8 0 0 1 104 92 Z" fill={c.accent} fillOpacity={0.25} {...s} />
      <Path d="M128 76 H132 A6 6 0 0 1 132 88 H128" fill="none" {...s} />
      <Path d="M112 62 Q109 56 113 52 M121 62 Q118 56 122 52" fill="none" {...s} stroke={c.accent} />
    </Svg>
  );
}

export function NoDeadlinesArt({ width = 160 }: ArtProps) {
  const c = usePalette();
  const s = { stroke: c.line, strokeWidth: W, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={width} height={(width * 3) / 4} viewBox="0 0 160 120">
      <Ellipse cx={80} cy={64} rx={68} ry={46} fill={c.soft} fillOpacity={0.1} />
      {/* Древко */}
      <Line x1={56} y1={22} x2={56} y2={102} {...s} />
      <Ellipse cx={56} cy={102} rx={14} ry={3.5} fill={c.line} fillOpacity={0.15} stroke="none" />
      {/* Флажок */}
      <Path d="M56 26 H108 L98 42 L108 58 H56 Z" fill={c.accent} fillOpacity={0.25} {...s} />
      <Path d="M71 42 L78 49 L92 35" fill="none" {...s} strokeWidth={3} stroke={c.accent} />
      {/* Искры «готово» */}
      <G stroke={c.accent} strokeWidth={W} strokeLinecap="round">
        <Line x1={120} y1={30} x2={120} y2={38} />
        <Line x1={116} y1={34} x2={124} y2={34} />
        <Line x1={126} y1={58} x2={126} y2={62} />
        <Line x1={124} y1={60} x2={128} y2={60} />
      </G>
      <Circle cx={38} cy={44} r={2.5} fill={c.accent} fillOpacity={0.6} />
    </Svg>
  );
}

export function NothingFoundArt({ width = 160 }: ArtProps) {
  const c = usePalette();
  const s = { stroke: c.line, strokeWidth: W, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={width} height={(width * 3) / 4} viewBox="0 0 160 120">
      <Ellipse cx={80} cy={64} rx={68} ry={46} fill={c.soft} fillOpacity={0.1} />
      {/* Лист чертежа с сеткой */}
      <Rect x={26} y={24} width={84} height={66} rx={8} fill={c.paper} {...s} />
      <G stroke={c.muted} strokeOpacity={0.3} strokeWidth={1}>
        {[38, 52, 66, 80].map((y) => (
          <Line key={`h${y}`} x1={30} y1={y} x2={106} y2={y} />
        ))}
        {[42, 58, 74, 90].map((x) => (
          <Line key={`v${x}`} x1={x} y1={28} x2={x} y2={86} />
        ))}
      </G>
      {/* Сечение балки на чертеже */}
      <Path d="M46 44 H70 M58 44 V70 M46 70 H70" fill="none" {...s} stroke={c.muted} strokeOpacity={0.6} />
      {/* Лупа */}
      <Circle cx={102} cy={72} r={20} fill={c.paper} fillOpacity={0.6} {...s} />
      <Line x1={116} y1={86} x2={132} y2={102} {...s} strokeWidth={6} stroke={c.accent} />
      <Path d="M97 66 Q102 62 107 66 Q107 71 102 73 V76" fill="none" {...s} />
      <Circle cx={102} cy={81} r={1.4} fill={c.line} />
    </Svg>
  );
}

/** Пустой экран: иллюстрация, заголовок, пояснение. */
export function EmptyState({
  art,
  title,
  text,
  compact = false,
}: {
  art: 'lessons' | 'deadlines' | 'search';
  title: string;
  text?: string;
  /** Маленькая иллюстрация — для блока внутри экрана. */
  compact?: boolean;
}) {
  const width = compact ? 120 : 160;
  return (
    <View style={styles.wrap}>
      {art === 'lessons' && <EmptyLessonsArt width={width} />}
      {art === 'deadlines' && <NoDeadlinesArt width={width} />}
      {art === 'search' && <NothingFoundArt width={width} />}
      <ThemedText type="smallBold" style={styles.title}>
        {title}
      </ThemedText>
      {text && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
          {text}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.one, paddingVertical: Spacing.two },
  title: { fontSize: 16, textAlign: 'center' },
  text: { textAlign: 'center', maxWidth: 300 },
});
