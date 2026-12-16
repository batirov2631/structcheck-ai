/**
 * Выбор Роль → Школа → Курс проходит в четырёх режимах:
 *  - first:    первый запуск, после выбора открывается главная;
 *  - edit:     «Сменить роль» из профиля — всё заново, затем возврат в профиль;
 *  - school:   «Школа» из профиля — только школа, роль и курс прежние;
 *  - reschool: старый профиль, школу которого не определить, — один раз школа
 *              (роль и курс сохранены), затем главная. Назад идти некуда.
 * Старый профиль заменяется только в самом конце, поэтому «Назад» на любом шаге
 * ничего не теряет.
 */

import { router } from 'expo-router';
import { useRef } from 'react';

import type { Course, Profile, Role } from './profile';
import type { SchoolId } from './schools';
import { isRole } from './profile';
import { useProfile } from './profile-context';
import { backTo, NAV_LOCK_MS, resetTo } from '../navigation/safe-nav';

export type OnboardingMode = 'first' | 'edit' | 'school' | 'reschool';

export function parseOnboardingMode(value: unknown): OnboardingMode {
  return value === 'edit' || value === 'school' || value === 'reschool' ? value : 'first';
}

/** Первая вкладка после входа: «Главная» (у студента — «Сегодня | Неделя», у специалиста — быстрый доступ). */
export function homeRouteFor(_role: Role): '/home' {
  return '/home';
}

/** Роль и курс, известные к началу выбора школы (зависят от режима). */
export function useOnboardingBase(
  mode: OnboardingMode,
  roleParam: unknown,
): { role: Role; course?: Course } | null {
  const { profile, pendingSchool } = useProfile();
  if (mode === 'school') {
    if (!profile) return null;
    return profile.role === 'student'
      ? { role: 'student', course: profile.course }
      : { role: 'specialist' };
  }
  if (mode === 'reschool') return pendingSchool;
  return isRole(roleParam) ? { role: roleParam } : null;
}

export function useFinishOnboarding() {
  const { setProfile } = useProfile();
  // Ref, а не state: два нажатия в одном кадре оба видят старый state «не сохраняем» —
  // и профиль сохранялся дважды, а в очередь навигации уходило два POP_TO_TOP.
  const busy = useRef(false);

  return async function finish(profile: Profile, mode: OnboardingMode) {
    if (busy.current) return;
    busy.current = true;
    try {
      await finishOnce(profile, mode);
    } finally {
      busy.current = false;
    }
  };

  async function finishOnce(profile: Profile, mode: OnboardingMode) {
    await setProfile(profile);
    // Переходы — через safe-nav: dismissAll/dismissTo без истории падают с ошибкой POP_TO_TOP.
    if (mode === 'edit' || mode === 'school') {
      backTo(router, '/profile');
    } else {
      // Убираем экраны выбора из истории, чтобы «назад» с главной не вёл к ним.
      // Дальше решает стартовый экран: нет имени/аватара — спросит их, после первой настройки —
      // один раз «Добро пожаловать», иначе — главная вкладка роли.
      resetTo(router, '/');
    }
  }
}

/**
 * Школа выбрана: студенту без курса — экран курса, иначе профиль готов.
 */
export function useContinueAfterSchool() {
  const finish = useFinishOnboarding();
  const pushedAt = useRef(0);

  return async function continueAfterSchool(
    base: { role: Role; course?: Course },
    schoolId: SchoolId,
    mode: OnboardingMode,
  ) {
    // Двойное нажатие на школу не должно открывать «Курс» дважды.
    if (Date.now() - pushedAt.current < NAV_LOCK_MS) return;
    pushedAt.current = Date.now();
    if (base.role === 'specialist') {
      await finish({ role: 'specialist', schoolId }, mode);
      return;
    }
    if (base.course === undefined) {
      router.push({ pathname: '/course', params: { schoolId, mode } });
      return;
    }
    await finish({ role: 'student', schoolId, course: base.course }, mode);
  };
}
