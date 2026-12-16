/**
 * Поиск по школам из data/schools.ts. Чистые функции — их проверяют тесты.
 */

import { OTHER_SCHOOL, SCHOOLS, type SchoolData, type SchoolId } from '../data/schools';

export type { SchoolId } from '../data/schools';

/** Все варианты выбора: три школы и «Другое». */
export const ALL_SCHOOLS: readonly SchoolData[] = [...SCHOOLS, OTHER_SCHOOL];

export function findSchool(id: string): SchoolData | undefined {
  return ALL_SCHOOLS.find((s) => s.id === id);
}

export function isSchoolId(value: unknown): value is SchoolId {
  return typeof value === 'string' && findSchool(value) !== undefined;
}

/** «Школа строительства» или «Другое». */
export function schoolName(id: string): string {
  return findSchool(id)?.name ?? id;
}

/** Школа по коду группы из прежней версии (rpzs → construction). Неизвестный код — undefined. */
export function schoolForLegacyGroup(groupId: unknown): SchoolId | undefined {
  if (typeof groupId !== 'string') return undefined;
  return ALL_SCHOOLS.find((s) => s.legacyGroupIds.includes(groupId))?.id;
}

/** Коды специальностей каталога норм, «свои» для школы. Пусто — только документы all. */
export function normCodesForSchool(id: string): string[] {
  return [...(findSchool(id)?.normCodes ?? [])];
}
