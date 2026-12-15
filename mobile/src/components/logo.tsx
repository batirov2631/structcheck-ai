/**
 * Логотип StructCheck AI, вариант А «Калька» (выбран 2026-11-23):
 * сечение двутавра на тёмно-синей «кальке» с тонкой сеткой и оранжевая искра ИИ.
 * Те же формы — в иконке приложения (assets/images/icon.png) и на экране загрузки.
 */

import Svg, { G, Path, Rect } from 'react-native-svg';

/** Контур двутавра и искры в системе 128×128 — общие для логотипа и иконки. */
export const BEAM_PATH = 'M34 34H82V46H64V82H82V94H34V82H52V46H34Z';
export const SPARK_PATH = 'M98 22 L102 34 L114 38 L102 42 L98 54 L94 42 L82 38 L94 34 Z';
const GRID_PATH = 'M0 32H128M0 64H128M0 96H128M32 0V128M64 0V128M96 0V128';

export function Logo({ size = 72 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128" accessibilityLabel="StructCheck AI">
      <Rect width={128} height={128} rx={30} fill="#1A1446" />
      <G stroke="#2A2170" strokeWidth={1}>
        <Path d={GRID_PATH} />
      </G>
      <Path d={BEAM_PATH} fill="#FFFFFF" />
      <Path d={SPARK_PATH} fill="#9D88FF" />
    </Svg>
  );
}
