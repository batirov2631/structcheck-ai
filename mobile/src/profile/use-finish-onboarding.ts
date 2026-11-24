/**
 * Выбор Роль → Школа → Группа → Курс проходит в четырёх режимах:
 *  - first:   первый запуск, после выбора открывается главная;
 *  - edit:    «Сменить роль» из профиля — всё заново, затем возврат в профиль;
 *  - group:   «Сменить группу» из профиля — только школа и группа, роль и курс прежние;
 *  - regroup: старый профиль с группой не из списка — один раз школа и группа
 *             (роль и курс сохранены), затем главная. Назад идти некуда.
 * Старый профиль заменяется только в самом конце, поэтому «Назад» на любом шаге
 * ничего не теряет.
 */

import { router } from 'expo-router';
import { useRef } from 'react';

import type { Course, Profile, Role } from './profile';
import { isRole } from './profile';
import { useProfile } from './profile-context';
import { backTo, NAV_LOCK_MS, resetTo } from '../navigation/safe-nav';

export type OnboardingMode = 'first' | 'edit' | 'group' | 'regroup';

export function parseOnboardingMode(value: unknown): OnboardingMode {
  return value === 'edit' || value === 'group' || value === 'regroup' ? value : 'first';
}

/** Главная вкладка роли: у студента «Сегодня», у специалиста «Главная». */
export function homeRouteFor(role: Role): '/today' | '/home' {
  return role === 'student' ? '/today' : '/home';
}

/** Роль и курс, известные к началу выбора группы (зависят от режима). */
export function useOnboardingBase(
  mode: OnboardingMode,
  roleParam: unknown,
): { role: Role; course?: Course } | null {
  const { profile, pendingRegroup } = useProfile();
  if (mode === 'group') {
    if (!profile) return null;
    return profile.role === 'student'
      ? { role: 'student', course: profile.course }
      : { role: 'specialist' };
  }
  if (mode === 'regroup') return pendingRegroup;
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
    if (mode === 'edit' || mode === 'group') {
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
 * Группа выбрана: студенту без курса — экран курса, иначе профиль готов.
 */
export function useContinueAfterGroup() {
  const finish = useFinishOnboarding();
  const pushedAt = useRef(0);

  return async function continueAfterGroup(
    base: { role: Role; course?: Course },
    groupId: string,
    mode: OnboardingMode,
  ) {
    // Двойное нажатие на группу не должно открывать «Курс» дважды.
    if (Date.now() - pushedAt.current < NAV_LOCK_MS) return;
    pushedAt.current = Date.now();
    if (base.role === 'specialist') {
      await finish({ role: 'specialist', groupId }, mode);
      return;
    }
    if (base.course === undefined) {
      router.push({ pathname: '/course', params: { groupId, mode } });
      return;
    }
    await finish({ role: 'student', groupId, course: base.course }, mode);
  };
}
