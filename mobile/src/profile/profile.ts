/**
 * Профиль пользователя: роль, специальность и (у студента) курс.
 * Чистые функции без React и без доступа к памяти телефона, поэтому их легко тестировать.
 */

import { getSpecialty, isSpecialtyId, type SpecialtyId } from './specialties';

export type Role = 'student' | 'specialist';

export const ROLE_LABELS: Record<Role, string> = {
  student: 'Студент',
  specialist: 'Специалист',
};

export type Course = 1 | 2 | 3 | 4 | 5 | 'master';

export const COURSES: readonly Course[] = [1, 2, 3, 4, 5, 'master'];

export function courseLabel(course: Course): string {
  return course === 'master' ? 'Магистратура' : `${course} курс`;
}

export function isCourse(value: unknown): value is Course {
  return COURSES.includes(value as Course);
}

export type Profile =
  | { role: 'student'; specialtyId: SpecialtyId; course: Course }
  | { role: 'specialist'; specialtyId: SpecialtyId };

/**
 * Версия формата хранения. 2 — добавлен курс и коды специальностей как в каталоге норм.
 * Профиль старого формата не читается: приложение один раз заново спросит роль.
 */
export const PROFILE_FORMAT_VERSION = 2;

export function isRole(value: unknown): value is Role {
  return value === 'student' || value === 'specialist';
}

/** Строка для шапки и профиля: «Студент · РПЗС · 2 курс» или «Специалист · ТГВ». */
export function profileSummary(profile: Profile): string {
  const parts = [ROLE_LABELS[profile.role], getSpecialty(profile.specialtyId).shortName];
  if (profile.role === 'student') parts.push(courseLabel(profile.course));
  return parts.join(' · ');
}

/** Профиль → строка для сохранения в памяти телефона. */
export function serializeProfile(profile: Profile): string {
  return JSON.stringify({ version: PROFILE_FORMAT_VERSION, ...profile });
}

/**
 * Строка из памяти телефона → профиль.
 * Возвращает null, если данных нет или они повреждены: тогда приложение заново спросит роль.
 */
export function parseProfile(raw: string | null): Profile | null {
  if (raw === null) return null;

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;

  const { version, role, specialtyId, course } = data as Record<string, unknown>;
  if (version !== PROFILE_FORMAT_VERSION) return null;
  if (!isSpecialtyId(specialtyId)) return null;

  if (role === 'student') {
    if (!isCourse(course)) return null;
    return { role, specialtyId, course };
  }
  if (role === 'specialist') {
    return { role, specialtyId };
  }
  return null;
}
