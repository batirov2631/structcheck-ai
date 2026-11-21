/**
 * Выбор роли → специальности → курса проходит в двух режимах:
 *  - first: первый запуск, после выбора открывается главная;
 *  - edit:  «Изменить роль» из профиля, после выбора — возврат в профиль.
 * Старый профиль заменяется только в самом конце, поэтому «Назад» на любом шаге
 * ничего не теряет.
 */

import { router } from 'expo-router';

import type { Profile, Role } from './profile';
import { useProfile } from './profile-context';

export type OnboardingMode = 'first' | 'edit';

/** Главная вкладка роли: у студента «Сегодня», у специалиста «Главная». */
export function homeRouteFor(role: Role): '/today' | '/home' {
  return role === 'student' ? '/today' : '/home';
}

export function parseOnboardingMode(value: unknown): OnboardingMode {
  return value === 'edit' ? 'edit' : 'first';
}

export function useFinishOnboarding() {
  const { setProfile } = useProfile();

  return async function finish(profile: Profile, mode: OnboardingMode) {
    await setProfile(profile);
    if (mode === 'edit') {
      router.dismissTo('/profile');
    } else {
      // Убираем экраны выбора из истории, чтобы «назад» с главной не вёл к ним.
      router.dismissAll();
      router.replace(homeRouteFor(profile.role));
    }
  };
}
