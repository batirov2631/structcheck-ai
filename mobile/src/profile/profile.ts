/**
 * Профиль пользователя: роль и специальность.
 * Чистые функции без React и без доступа к памяти телефона, поэтому их легко тестировать.
 */

import { isSpecialtyId, type SpecialtyId } from './specialties';

export type Role = 'student' | 'specialist';

export const ROLE_LABELS: Record<Role, string> = {
  student: 'Студент',
  specialist: 'Специалист',
};

export interface Profile {
  role: Role;
  specialtyId: SpecialtyId;
}

/**
 * Версия формата хранения. Если формат профиля поменяется, увеличим число,
 * и старые сохранённые данные не будут прочитаны по ошибке.
 */
export const PROFILE_FORMAT_VERSION = 1;

export function isRole(value: unknown): value is Role {
  return value === 'student' || value === 'specialist';
}

/** Профиль → строка для сохранения в памяти телефона. */
export function serializeProfile(profile: Profile): string {
  return JSON.stringify({
    version: PROFILE_FORMAT_VERSION,
    role: profile.role,
    specialtyId: profile.specialtyId,
  });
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

  const { version, role, specialtyId } = data as Record<string, unknown>;
  if (version !== PROFILE_FORMAT_VERSION) return null;
  if (!isRole(role)) return null;
  if (!isSpecialtyId(specialtyId)) return null;

  return { role, specialtyId };
}
