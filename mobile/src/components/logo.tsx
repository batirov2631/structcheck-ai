/**
 * Логотип StructCheck — «Стройка, ночной вариант» (выбран автором 2026-12-15): кран и дома на тёмно-синем.
 * withTitle — с названием «StructCheck» сверху (экраны входа, заставка); без него — значок (экран кода).
 * Рисунок — общий с иконкой приложения и шапкой PDF: src/brand/icon.ts.
 */

import { Platform } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { HTML_SYSTEM_FONT, iconSvg } from '@/brand/icon';

/** Шрифт названия: в браузере — системный стек; на iPhone не задаём — берётся системный (San Francisco). */
const TITLE_FONT = Platform.OS === 'web' ? HTML_SYSTEM_FONT : undefined;

export function Logo({ size = 72, withTitle = false }: { size?: number; withTitle?: boolean }) {
  // Название мельче ~100 px не читается — тогда только значок.
  const title = withTitle && size >= 100;
  return (
    <SvgXml
      xml={iconSvg({ title, rounded: true, small: size < 50, size, fontFamily: TITLE_FONT })}
      width={size}
      height={size}
      accessibilityLabel="StructCheck"
    />
  );
}
