/**
 * Поиск по школам и группам из data/schools.ts. Чистые функции — их проверяют тесты.
 */

import { OTHER_GROUP, SCHOOLS, type GroupData, type SchoolData } from '../data/schools';

export interface GroupInfo {
  id: string;
  name: string;
  /** null — пункт «Другое» без школы. */
  school: SchoolData | null;
}

export function findSchool(id: string): SchoolData | undefined {
  return SCHOOLS.find((s) => s.id === id);
}

export function findGroup(id: string): GroupInfo | undefined {
  if (id === OTHER_GROUP.id) return { id: OTHER_GROUP.id, name: OTHER_GROUP.name, school: null };
  for (const school of SCHOOLS) {
    const g: GroupData | undefined = school.groups.find((x) => x.id === id);
    if (g) return { id: g.id, name: g.name, school };
  }
  return undefined;
}

export function isGroupId(value: unknown): value is string {
  return typeof value === 'string' && findGroup(value) !== undefined;
}

/** «Школа строительства · РПЗС» или «Другое». */
export function groupLabel(groupId: string): string {
  const g = findGroup(groupId);
  if (!g) return groupId;
  return g.school ? `${g.school.name} · ${g.name}` : g.name;
}

/**
 * Коды специальностей каталога норм для группы: свои коды группы + коды её школы.
 * Пустой список — своих норм пока нет, видны только документы с кодом all.
 */
export function normCodesForGroup(groupId: string): string[] {
  const g = findGroup(groupId);
  if (!g) return [];
  const own = g.school?.groups.find((x) => x.id === groupId)?.normCodes ?? [];
  const school = g.school?.normCodes ?? [];
  return [...new Set([...own, ...school])];
}

/** Расчёт балки — только для РПЗС. */
export function hasBeamCalc(groupId: string): boolean {
  return groupId === 'rpzs';
}
