/**
 * Оформление разделов «Расчётов»: цвет квадратика, значок и короткая подпись «что здесь».
 * Цвета — как в «Настройках» iPhone (TileColors): по нормам РК — синий, сопромат — оранжевый,
 * единицы — зелёный, площади и объёмы — бирюзовый, уклоны — фиолетовый, инструменты — красный.
 */

import type Ionicons from '@expo/vector-icons/Ionicons';

import { TileColors } from '../constants/theme';
import type { TopicId } from './types';

type IconName = keyof typeof Ionicons.glyphMap;

export const TOPIC_STYLE: Record<TopicId, { color: string; icon: IconName; description: string }> = {
  mechanics: {
    color: TileColors.orange,
    icon: 'barbell',
    description: 'Реакции, момент, поперечная сила, прогиб — формулы сопромата, без норм',
  },
  units: {
    color: TileColors.green,
    icon: 'swap-horizontal',
    description: 'Сила, длина, нагрузка, момент, давление: кН ↔ тс ↔ кгс и др.',
  },
  geometry: {
    color: TileColors.teal,
    icon: 'cube',
    description: 'Площади фигур и объём бетона для плиты и фундаментов',
  },
  slopes: {
    color: TileColors.purple,
    icon: 'trending-up',
    description: 'Проценты, градусы и промилле, перепад на метр',
  },
};

/** «По нормам РК» и «Инструменты». */
export const NORMS_CALC_STYLE = { color: TileColors.blue, icon: 'construct' as IconName, description: 'Расчёты по СП РК EN 1993-1-1' };
export const TOOLS_STYLE = { color: TileColors.red, icon: 'document-text' as IconName, description: 'Работает без интернета' };
