/**
 * Профиль пользователя: роль, школа и, у студента, курс (групп нет с 2026-12-16).
 * Чистые функции без React и без доступа к памяти телефона, поэтому их легко тестировать.
 */

import { isSchoolId, schoolForLegacyGroup, schoolName, type SchoolId } from './schools';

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
  | { role: 'student'; schoolId: SchoolId; course: Course }
  | { role: 'specialist'; schoolId: SchoolId };

export function isRole(value: unknown): value is Role {
  return value === 'student' || value === 'specialist';
}

/** «Студент · Школа строительства · 2 курс», «Специалист · Другое». */
export function profileSummary(profile: Profile): string {
  const parts = [ROLE_LABELS[profile.role], schoolName(profile.schoolId)];
  if (profile.role === 'student') parts.push(courseLabel(profile.course));
  return parts.join(' · ');
}

/** «Школа строительства · 2 курс» (подзаголовок «Главной»). */
export function schoolAndCourse(profile: Profile): string {
  return [schoolName(profile.schoolId), profile.role === 'student' ? courseLabel(profile.course) : null]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Версия формата хранения.
 * 1 — роль и специальность; 2 — добавлен курс; 3 — специальность заменена на группу (школа → группа);
 * 4 — только школа, без группы (2026-12-16).
 */
export const PROFILE_FORMAT_VERSION = 4;

export function serializeProfile(profile: Profile): string {
  return JSON.stringify({ version: PROFILE_FORMAT_VERSION, ...profile });
}

/** Результат чтения профиля из памяти телефона. */
export type ProfileLoad =
  /** Профиль в порядке. migrated — прочитан из старого формата, его стоит пересохранить. */
  | { kind: 'ok'; profile: Profile; migrated: boolean }
  /** Роль (и курс) известны, но школу определить нельзя — один раз спросить школу (и курс). */
  | { kind: 'needs-school'; role: Role; course?: Course }
  /** Профиля нет или он не читается — обычный первый вход. */
  | { kind: 'none' };

function build(role: Role, schoolId: SchoolId, course: Course | undefined): Profile | null {
  if (role === 'specialist') return { role, schoolId };
  return course === undefined ? null : { role, schoolId, course };
}

/** Старые коды специальностей (форматы 1–2), которых не было среди групп, — сразу в школу. */
const LEGACY_SPECIALTY_SCHOOL: Record<string, SchoolId> = { arch: 'arch-design', design: 'arch-design', geo: 'engineering' };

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

  // Формат 4: школа. Формат 3: группа → её школа. Форматы 1–2: «специальность» → школа.
  // Расписание, дела и история хранятся отдельно и при переносе не меняются.
  let school: SchoolId | undefined;
  if (d.version === PROFILE_FORMAT_VERSION) school = isSchoolId(d.schoolId) ? d.schoolId : undefined;
  else if (d.version === 3) school = schoolForLegacyGroup(d.groupId);
  else if (d.version === 1 || d.version === 2) {
    const code = d.specialtyId;
    school = schoolForLegacyGroup(code) ?? (typeof code === 'string' ? LEGACY_SPECIALTY_SCHOOL[code] : undefined);
  } else return { kind: 'none' };

  const migrated = d.version !== PROFILE_FORMAT_VERSION;
  if (school !== undefined) {
    const profile = build(role, school, course);
    if (profile) return { kind: 'ok', profile, migrated };
  }
  // Школу не определить (неизвестный код) или у студента нет курса (формат 1).
  return course === undefined ? { kind: 'needs-school', role } : { kind: 'needs-school', role, course };
}
