/**
 * Ширина, в которой рисуется приложение.
 * В вебе на широком экране (ноутбук, монитор) приложение стоит колонкой по центру шириной не больше
 * WEB_MAX_WIDTH (см. components/app-background.tsx), поэтому раскладки, которые считают ширину сами
 * (сетка аватаров, клетка в шапке), берут её отсюда, а не из ширины окна.
 */

import { Platform, useWindowDimensions } from 'react-native';

/** Ширина колонки приложения в браузере — как у большого телефона или планшета в портрете. */
export const WEB_MAX_WIDTH = 680;

/** Ширина колонки: на телефоне — ширина экрана, в вебе — не больше WEB_MAX_WIDTH. */
export function contentWidth(windowWidth: number, os: string = Platform.OS): number {
  return os === 'web' ? Math.min(windowWidth, WEB_MAX_WIDTH) : windowWidth;
}

export function useContentWidth(): number {
  const { width } = useWindowDimensions();
  return contentWidth(width);
}
