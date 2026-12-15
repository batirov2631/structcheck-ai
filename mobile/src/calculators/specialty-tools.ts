/**
 * Функции раздела «Расчёты», привязанные к специальности (в отличие от общих калькуляторов
 * из registry.ts). Выбор группы ничего не скрывает: свои — сверху, чужие — в блоке
 * «Дополнительно: другие специальности». Новая функция — одна запись в SPECIALTY_TOOLS.
 * Коды групп — из data/schools.ts.
 */

import { findGroup } from '../profile/groups';

export interface SpecialtyTool {
  id: string;
  title: string;
  text: string;
  /** Подпись внизу плитки. */
  badge: string;
  /** Экран Expo Router. */
  href: '/steel-beam';
  /** Группы, у которых функция стоит сверху. */
  groups: string[];
  /** Слова для поиска в «Расчётах». */
  keywords: RegExp;
}

export const SPECIALTY_TOOLS: SpecialtyTool[] = [
  {
    id: 'steel-beam',
    title: 'Стальная балка по нормам',
    text: 'СП РК EN 1993-1-1: изгиб, срез, прогиб; ход расчёта с пунктами; PDF',
    badge: 'Проверка по нормам',
    href: '/steel-beam',
    groups: ['rpzs'],
    keywords: /балк|стал|двутавр|норм|en 1993|сп рк/i,
  },
];

/** Название специальности для заголовка в «Дополнительно»: «РПЗС». */
export function specialtyName(tool: SpecialtyTool): string {
  return tool.groups.map((g) => findGroup(g)?.name ?? g).join(', ');
}

export interface SpecialtyToolGroup {
  name: string;
  tools: SpecialtyTool[];
}

/** Свои функции — сверху; остальные — по специальностям для блока «Дополнительно». */
export function splitTools(
  groupId: string,
  tools: readonly SpecialtyTool[] = SPECIALTY_TOOLS,
): { mine: SpecialtyTool[]; extra: SpecialtyToolGroup[] } {
  const mine = tools.filter((t) => t.groups.includes(groupId));
  const extra: SpecialtyToolGroup[] = [];
  for (const t of tools) {
    if (mine.includes(t)) continue;
    const name = specialtyName(t);
    const same = extra.find((g) => g.name === name);
    if (same) same.tools.push(t);
    else extra.push({ name, tools: [t] });
  }
  return { mine, extra };
}

/** Поиск: находит и свои, и чужие функции (свои — первыми). */
export function searchTools(groupId: string, query: string, tools: readonly SpecialtyTool[] = SPECIALTY_TOOLS): SpecialtyTool[] {
  const q = query.trim();
  if (q === '') return [];
  const { mine, extra } = splitTools(groupId, tools);
  return [...mine, ...extra.flatMap((g) => g.tools)].filter((t) => t.keywords.test(q));
}
