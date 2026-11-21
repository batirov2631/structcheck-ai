/**
 * Логотип StructCheck AI — своя эмблема (без символики вуза):
 * сечение двутавра (стальная балка) в скруглённом квадрате с синим градиентом
 * и оранжевая галочка «проверено».
 */

import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export function Logo({ size = 72 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="StructCheck AI">
      <Defs>
        <LinearGradient id="logoBg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#3B82F6" />
          <Stop offset="1" stopColor="#1E3A8A" />
        </LinearGradient>
      </Defs>
      <Rect x={2} y={2} width={60} height={60} rx={16} fill="url(#logoBg)" />
      {/* Лёгкий блик сверху — как у стекла. */}
      <Path d="M2 18 A16 16 0 0 1 18 2 H46 A16 16 0 0 1 62 18 V22 Q32 30 2 22 Z" fill="#FFFFFF" fillOpacity={0.12} />
      {/* Сечение двутавра: верхняя полка, стенка, нижняя полка. */}
      <Rect x={16} y={15} width={28} height={6} rx={2} fill="#FFFFFF" />
      <Rect x={27} y={20} width={6} height={24} rx={1.5} fill="#FFFFFF" />
      <Rect x={16} y={43} width={28} height={6} rx={2} fill="#FFFFFF" />
      {/* Галочка «проверено». */}
      <Circle cx={47} cy={47} r={11} fill="#F97316" stroke="#1E3A8A" strokeWidth={2.5} />
      <Path
        d="M41.8 47.3 L45.4 50.8 L52.3 43.6"
        stroke="#FFFFFF"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
