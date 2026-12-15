/**
 * Логотип StructCheck AI, вариант A (выбран автором 2026-12-15, редизайн iOS):
 * белое сечение двутавра на системном синем и белый кружок с синей галочкой — «проверено».
 * Без градиентов. Те же формы — в иконке приложения (assets/images/icon.png) и на экране загрузки.
 */

import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Контур двутавра, кружок и галочка в системе 128×128 — общие для логотипа и иконки. */
export const BEAM_PATH = 'M23.75 27.5H91.25V39.5H63.75V80.5H91.25V92.5H23.75V80.5H51.25V39.5H23.75Z';
export const CHECK_PATH = 'M80 90.75L87.75 98.5L101.5 83';
export const LOGO_BLUE = '#007AFF';

export function Logo({ size = 72 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128" accessibilityLabel="StructCheck AI">
      <Rect width={128} height={128} rx={28.8} fill={LOGO_BLUE} />
      <Path d={BEAM_PATH} fill="#FFFFFF" />
      <Circle cx={90.5} cy={90.5} r={21} fill="#FFFFFF" />
      <Path d={CHECK_PATH} fill="none" stroke={LOGO_BLUE} strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
