/**
 * Свои SVG-иконки разделов (вкладок). Единый стиль:
 *  - сетка 24×24, линия 1,75, скруглённые концы и углы;
 *  - второй тон — заливка акцентом (оранжевый «как каска») с прозрачностью;
 *    у выбранной вкладки заливка ярче.
 * Цвет линии приходит от панели вкладок (активный/неактивный), цвет акцента — из темы.
 */

import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

export interface SectionIconProps {
  color: string;
  accent: string;
  size?: number;
  /** Выбранная вкладка — второй тон ярче. */
  focused?: boolean;
}

const STROKE = 1.75;

function base(color: string) {
  return {
    stroke: color,
    strokeWidth: STROKE,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
}

function tone(accent: string, focused?: boolean) {
  return { fill: accent, fillOpacity: focused ? 0.45 : 0.22, stroke: 'none' };
}

/** «Сегодня»: лист календаря с солнцем. */
export function TodayIcon({ color, accent, size = 26, focused }: SectionIconProps) {
  const s = base(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={15} r={3} {...tone(accent, focused)} />
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} {...s} />
      <Line x1={8} y1={3} x2={8} y2={7} {...s} />
      <Line x1={16} y1={3} x2={16} y2={7} {...s} />
      <Line x1={3.5} y1={10} x2={20.5} y2={10} {...s} />
      <Circle cx={12} cy={15} r={2.2} {...s} />
    </Svg>
  );
}

/** «Расписание»: сетка недели. */
export function ScheduleIcon({ color, accent, size = 26, focused }: SectionIconProps) {
  const s = base(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={10.2} y={12.2} width={3.6} height={3.6} rx={1} {...tone(accent, focused)} />
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} {...s} />
      <Line x1={8} y1={3} x2={8} y2={7} {...s} />
      <Line x1={16} y1={3} x2={16} y2={7} {...s} />
      <Line x1={3.5} y1={10} x2={20.5} y2={10} {...s} />
      {[7.5, 12, 16.5].map((x) =>
        [14, 17.5].map((y) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={0.6} fill={color} stroke={color} strokeWidth={0.8} />),
      )}
    </Svg>
  );
}

/** «Расчёты»: балка на двух опорах под нагрузкой. */
export function CalcIcon({ color, accent, size = 26, focused }: SectionIconProps) {
  const s = base(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* Балка */}
      <Rect x={2.5} y={13} width={19} height={2.6} rx={1} {...tone(accent, focused)} />
      <Rect x={2.5} y={13} width={19} height={2.6} rx={1} {...s} />
      {/* Опоры: узкие треугольники и линия земли */}
      <Path d="M5 15.6 L3.6 18.6 H6.4 Z" {...s} />
      <Path d="M19 15.6 L17.6 18.6 H20.4 Z" {...s} />
      <Line x1={2.5} y1={20.8} x2={21.5} y2={20.8} {...s} strokeWidth={1.2} />
      {/* Равномерная нагрузка: линия и стрелки вниз */}
      <Line x1={6} y1={3.2} x2={18} y2={3.2} {...s} />
      {[6.5, 12, 17.5].map((x) => (
        <Path key={x} d={`M${x} 3.2 V10.2 M${x - 1.3} 8.9 L${x} 10.2 L${x + 1.3} 8.9`} {...s} strokeWidth={1.5} />
      ))}
    </Svg>
  );
}

/** «Нормы»: книга и линейка. */
export function NormsIcon({ color, accent, size = 26, focused }: SectionIconProps) {
  const s = base(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={3.5} y={3.5} width={11.5} height={17} rx={2} {...tone(accent, focused)} />
      <Rect x={3.5} y={3.5} width={11.5} height={17} rx={2} {...s} />
      <Line x1={7} y1={3.5} x2={7} y2={20.5} {...s} />
      <Line x1={9.5} y1={8} x2={12.5} y2={8} {...s} />
      <Rect x={17.2} y={3.5} width={3.6} height={17} rx={1} {...s} />
      {[7, 10.5, 14, 17.5].map((y) => (
        <Line key={y} x1={17.2} y1={y} x2={18.8} y2={y} {...s} />
      ))}
    </Svg>
  );
}

/** «ИИ-чат»: облачко с искрой. */
export function ChatIcon({ color, accent, size = 26, focused }: SectionIconProps) {
  const s = base(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 6.5 L13.1 9.4 L16 10.5 L13.1 11.6 L12 14.5 L10.9 11.6 L8 10.5 L10.9 9.4 Z"
        {...tone(accent, focused)}
      />
      <Path
        d="M7 4 H17 A4 4 0 0 1 21 8 V13 A4 4 0 0 1 17 17 H10 L5.5 20.5 V17 A3 3 0 0 1 3 14 V8 A4 4 0 0 1 7 4 Z"
        {...s}
      />
      <Path d="M12 6.5 L13.1 9.4 L16 10.5 L13.1 11.6 L12 14.5 L10.9 11.6 L8 10.5 L10.9 9.4 Z" {...s} strokeWidth={1.3} />
    </Svg>
  );
}

/** «Профиль»: строительная каска. */
export function ProfileIcon({ color, accent, size = 26, focused }: SectionIconProps) {
  const s = base(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4.5 15 A7.5 7.5 0 0 1 19.5 15 Z" {...tone(accent, focused)} />
      <Path d="M4.5 15 A7.5 7.5 0 0 1 19.5 15" {...s} />
      <Path d="M10 8 V5.8 A1 1 0 0 1 11 4.8 H13 A1 1 0 0 1 14 5.8 V8" {...s} />
      <Line x1={12} y1={8} x2={12} y2={15} {...s} />
      <Rect x={2.5} y={15} width={19} height={3} rx={1.5} {...s} />
    </Svg>
  );
}

/** «Главная» (специалист): дом-каркас. */
export function HomeIcon({ color, accent, size = 26, focused }: SectionIconProps) {
  const s = base(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={10} y={13.5} width={4} height={6.5} rx={0.8} {...tone(accent, focused)} />
      <Path d="M3.5 10.5 L12 4 L20.5 10.5" {...s} />
      <Path d="M5.5 9 V19 A1.5 1.5 0 0 0 7 20.5 H17 A1.5 1.5 0 0 0 18.5 19 V9" {...s} />
      <Rect x={10} y={13.5} width={4} height={7} rx={0.8} {...s} />
    </Svg>
  );
}
