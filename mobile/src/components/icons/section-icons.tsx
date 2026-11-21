/**
 * Свои SVG-иконки разделов (вкладок). Единый однотонный стиль:
 *  - сетка 24×24, линия 1,75, скруглённые концы и углы;
 *  - один цвет — цвет вкладки (серый у неактивной, синий у выбранной);
 *  - у выбранной вкладки — лёгкая заливка тем же цветом (как в системных приложениях iOS).
 */

import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

export interface SectionIconProps {
  color: string;
  size?: number;
  /** Выбранная вкладка — с лёгкой заливкой. */
  focused?: boolean;
}

const STROKE = 1.75;

function line(color: string) {
  return {
    stroke: color,
    strokeWidth: STROKE,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
}

/** Заливка формы: у выбранной вкладки — тем же цветом, полупрозрачно; иначе — нет. */
function fillFor(color: string, focused?: boolean) {
  return focused ? { fill: color, fillOpacity: 0.18 } : { fill: 'none' };
}

/** «Сегодня»: солнце. */
export function TodayIcon({ color, size = 26, focused }: SectionIconProps) {
  const s = line(color);
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
    const r = (deg * Math.PI) / 180;
    return {
      x1: 12 + Math.cos(r) * 6.8,
      y1: 12 + Math.sin(r) * 6.8,
      x2: 12 + Math.cos(r) * 9.2,
      y2: 12 + Math.sin(r) * 9.2,
    };
  });
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={4.2} {...s} {...fillFor(color, focused)} />
      {rays.map((p, i) => (
        <Line key={i} {...p} {...s} />
      ))}
    </Svg>
  );
}

/** «Пары» (расписание): календарь. */
export function ScheduleIcon({ color, size = 26, focused }: SectionIconProps) {
  const s = line(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} {...s} {...fillFor(color, focused)} />
      <Line x1={8} y1={3} x2={8} y2={7} {...s} />
      <Line x1={16} y1={3} x2={16} y2={7} {...s} />
      <Line x1={3.5} y1={10} x2={20.5} y2={10} {...s} />
      {[7.5, 12, 16.5].map((x) =>
        [13.8, 17.2].map((y) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={0.95} fill={color} />),
      )}
    </Svg>
  );
}

/** «Расчёты»: калькулятор. */
export function CalcIcon({ color, size = 26, focused }: SectionIconProps) {
  const s = line(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={5} y={2.5} width={14} height={19} rx={3} {...s} {...fillFor(color, focused)} />
      <Rect x={8} y={5.5} width={8} height={3.6} rx={1} {...s} fill="none" />
      {[8.6, 12, 15.4].map((x) =>
        [12.8, 15.6, 18.4].map((y) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={0.95} fill={color} />),
      )}
    </Svg>
  );
}

/** «Нормы»: книга. */
export function NormsIcon({ color, size = 26, focused }: SectionIconProps) {
  const s = line(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M6.5 3.5 H18.5 V17.5 H6.5 A2 2 0 0 0 4.5 19.5 V5.5 A2 2 0 0 1 6.5 3.5 Z"
        {...s}
        {...fillFor(color, focused)}
      />
      <Path d="M4.5 19.5 A2 2 0 0 0 6.5 21.5 H18.5 V17.5" {...s} fill="none" />
      <Line x1={8.5} y1={8} x2={15} y2={8} {...s} />
      <Line x1={8.5} y1={11.5} x2={13} y2={11.5} {...s} />
    </Svg>
  );
}

/** «ИИ-чат»: облачко с искрой. */
export function ChatIcon({ color, size = 26, focused }: SectionIconProps) {
  const s = line(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M7 4 H17 A4 4 0 0 1 21 8 V13 A4 4 0 0 1 17 17 H10 L5.5 20.5 V17 A3 3 0 0 1 3 14 V8 A4 4 0 0 1 7 4 Z"
        {...s}
        {...fillFor(color, focused)}
      />
      <Path
        d="M12 6.5 L13.1 9.4 L16 10.5 L13.1 11.6 L12 14.5 L10.9 11.6 L8 10.5 L10.9 9.4 Z"
        {...s}
        strokeWidth={1.3}
        fill="none"
      />
    </Svg>
  );
}

/** «Профиль»: человечек. */
export function ProfileIcon({ color, size = 26, focused }: SectionIconProps) {
  const s = line(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={8} r={3.8} {...s} {...fillFor(color, focused)} />
      <Path d="M4.5 20.5 A7.5 7.5 0 0 1 19.5 20.5 Z" {...s} {...fillFor(color, focused)} />
    </Svg>
  );
}

/** «Главная» (специалист): дом. */
export function HomeIcon({ color, size = 26, focused }: SectionIconProps) {
  const s = line(color);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M3.5 10.5 L12 4 L20.5 10.5 V19 A1.5 1.5 0 0 1 19 20.5 H5 A1.5 1.5 0 0 1 3.5 19 Z"
        {...s}
        {...fillFor(color, focused)}
      />
      <Rect x={10} y={14} width={4} height={6.5} rx={0.8} {...s} fill="none" />
    </Svg>
  );
}
