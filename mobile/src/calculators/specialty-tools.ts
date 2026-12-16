/**
 * Инструменты школ в «Расчётах» (решение автора 2026-12-16): у каждой школы свой — наверху,
 * инструменты других школ — в свёрнутом блоке «Дополнительно» с подписью школы.
 * «Другое» — все инструменты одним списком. Выбор школы ничего не скрывает, только меняет порядок.
 * Новый инструмент — одна запись в SPECIALTY_TOOLS. Коды школ — из data/schools.ts.
 */

import type Ionicons from '@expo/vector-icons/Ionicons';

// Только типы: файл без React Native, его проверяют тесты. Цвета подставляет экран (HeroColors, TileColors).
import type { HeroColors, TileColors } from '../constants/theme';
import type { SchoolId } from '../data/schools';
import { schoolName } from '../profile/schools';

type IconName = keyof typeof Ionicons.glyphMap;

export interface SpecialtyTool {
  id: string;
  title: string;
  /** Короткое название для крупной карточки. */
  short: string;
  /** Подпись в списке. */
  text: string;
  /** Подпись на крупной карточке (коротко). */
  heroText: string;
  /** Значок крупной карточки: Ionicons или 'beam' — двутавр. */
  icon: IconName | 'beam';
  /** Цвет крупной карточки (ключ HeroColors). */
  heroColor: keyof typeof HeroColors;
  /** Значок и цвет квадратика в списке (ключ TileColors). */
  listIcon: IconName;
  color: keyof typeof TileColors;
  /** «По нормам РК» или «Учебный расчёт по формуле». */
  badge: string;
  /** Экран Expo Router. */
  href: '/steel-beam' | '/coordinates' | '/stairs';
  /** Школа, у которой инструмент стоит наверху. */
  school: Exclude<SchoolId, 'other'>;
  /** Слова для поиска в «Расчётах». */
  keywords: RegExp;
}

export const SPECIALTY_TOOLS: SpecialtyTool[] = [
  {
    id: 'steel-beam',
    title: 'Стальная балка по нормам',
    short: 'Стальная балка',
    text: 'СП РК EN 1993-1-1: изгиб, срез, прогиб; ход расчёта с пунктами; PDF',
    heroText: 'Изгиб, срез, прогиб, PDF',
    icon: 'beam',
    heroColor: 'orange',
    listIcon: 'construct',
    color: 'blue',
    badge: 'Проверка по нормам',
    href: '/steel-beam',
    school: 'construction',
    keywords: /балк|стал|двутавр|норм|en 1993|сп рк/i,
  },
  {
    id: 'coordinates',
    title: 'Координаты: расстояния, углы, площадь',
    short: 'Координаты',
    text: 'Обратная и прямая задачи, дирекционные углы, площадь по Гауссу, периметр; PDF',
    heroText: 'Стороны, углы, площадь участка',
    icon: 'locate',
    heroColor: 'purple',
    listIcon: 'locate',
    color: 'teal',
    badge: 'Учебный расчёт по формуле',
    href: '/coordinates',
    school: 'engineering',
    keywords: /коорд|геодез|дирекц|азимут|площад|участ|гаусс|периметр|обратн|прям.*задач|точк/i,
  },
  {
    id: 'stairs',
    title: 'Расчёт лестницы',
    short: 'Лестница',
    text: 'Подъёмы, ступень по формуле 2h + b = 630, проекция марша, уклон; PDF',
    heroText: 'Ступени, марш, уклон',
    icon: 'stats-chart',
    heroColor: 'orange',
    listIcon: 'stats-chart',
    color: 'purple',
    badge: 'Учебный расчёт по формуле',
    href: '/stairs',
    school: 'arch-design',
    keywords: /лестн|ступен|подъём|подъем|проступ|марш|блондел/i,
  },
];

export interface SpecialtyToolGroup {
  /** Название школы: «Школа инженерии». */
  name: string;
  tools: SpecialtyTool[];
}

/** Свои инструменты — наверху (у «Другое» — все); остальные — по школам для блока «Дополнительно». */
export function splitTools(
  schoolId: string,
  tools: readonly SpecialtyTool[] = SPECIALTY_TOOLS,
): { mine: SpecialtyTool[]; extra: SpecialtyToolGroup[] } {
  const mine = schoolId === 'other' ? [...tools] : tools.filter((t) => t.school === schoolId);
  const extra: SpecialtyToolGroup[] = [];
  for (const t of tools) {
    if (mine.includes(t)) continue;
    const name = schoolName(t.school);
    const same = extra.find((g) => g.name === name);
    if (same) same.tools.push(t);
    else extra.push({ name, tools: [t] });
  }
  return { mine, extra };
}

/** Поиск: находит и свои, и чужие инструменты (свои — первыми). */
export function searchTools(schoolId: string, query: string, tools: readonly SpecialtyTool[] = SPECIALTY_TOOLS): SpecialtyTool[] {
  const q = query.trim();
  if (q === '') return [];
  const { mine, extra } = splitTools(schoolId, tools);
  return [...mine, ...extra.flatMap((g) => g.tools)].filter((t) => t.keywords.test(q));
}
