/**
 * Профиль пользователя: роль, группа (по ней — школа) и, у студента, курс.
 * Чистые функции без React и без доступа к памяти телефона, поэтому их легко тестировать.
 */

import { findGroup, groupLabel, isGroupId } from './groups';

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

/** Курс из параметра адреса: '2' → 2, 'master' → 'master', иначе undefined. */
export function parseCourseParam(value: unknown): Course | undefined {
  if (value === 'master') return 'master';
  const n = typeof value === 'string' && /^\d$/.test(value) ? Number(value) : NaN;
  return isCourse(n) ? n : undefined;
}

export type Profile =
  | { role: 'student'; groupId: string; course: Course }
  | { role: 'specialist'; groupId: string };

export function isRole(value: unknown): value is Role {
  return value === 'student' || value === 'specialist';
}

/** «Студент · Школа строительства · РПЗС · 2 курс», «Специалист · Другое». */
export function profileSummary(profile: Profile): string {
  const parts = [ROLE_LABELS[profile.role], groupLabel(profile.groupId)];
  if (profile.role === 'student') parts.push(courseLabel(profile.course));
  return parts.join(' · ');
}

export function groupName(profile: Profile): string {
  return findGroup(profile.groupId)?.name ?? profile.groupId;
}

/**
 * Версия формата хранения.
 * 1 — роль и специальность; 2 — добавлен курс; 3 — специальность заменена на группу (школа → группа).
 */
export const PROFILE_FORMAT_VERSION = 3;

export function serializeProfile(profile: Profile): string {
  return JSON.stringify({ version: PROFILE_FORMAT_VERSION, ...profile });
}

/** Результат чтения профиля из памяти телефона. */
export type ProfileLoad =
  /** Профиль в порядке. migrated — прочитан из старого формата, его стоит пересохранить. */
  | { kind: 'ok'; profile: Profile; migrated: boolean }
  /** Роль (и курс) известны, но группы нет в новом списке — один раз спросить школу и группу. */
  | { kind: 'needs-group'; role: Role; course?: Course }
  /** Профиля нет или он не читается — обычный первый вход. */
  | { kind: 'none' };

function build(role: Role, groupId: string, course: Course | undefined): Profile | null {
  if (role === 'specialist') return { role, groupId };
  return course === undefined ? null : { role, groupId, course };
}

export function readProfile(raw: string | null): ProfileLoad {
  if (raw === null) return { kind: 'none' };

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { kind: 'none' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { kind: 'none' };

  const d = data as Record<string, unknown>;
  if (!isRole(d.role)) return { kind: 'none' };
  const role = d.role;
  const course = role === 'student' && isCourse(d.course) ? d.course : undefined;

  // Текущий формат: группа по коду; старые форматы 1–2: «специальность».
  // Если старое значение совпадает с группой нового списка (rpzs, tgv, tpgs, other) — переносим сами.
  let groupCandidate: unknown;
  if (d.version === PROFILE_FORMAT_VERSION) groupCandidate = d.groupId;
  else if (d.version === 1 || d.version === 2) groupCandidate = d.specialtyId;
  else return { kind: 'none' };

  const migrated = d.version !== PROFILE_FORMAT_VERSION;
  if (isGroupId(groupCandidate)) {
    const profile = build(role, groupCandidate, course);
    if (profile) return { kind: 'ok', profile, migrated };
  }
  // Группы нет в списке (например, «Архитектура» из старого формата) или у студента нет курса.
  return course === undefined ? { kind: 'needs-group', role } : { kind: 'needs-group', role, course };
}
