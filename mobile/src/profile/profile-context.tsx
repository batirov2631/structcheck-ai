/**
 * Общий доступ к профилю для всех экранов.
 * При запуске читает профиль из памяти телефона, дальше хранит его в состоянии React.
 *
 * Профиль с группой (до 2026-12-16) сам переходит на школу и пересохраняется.
 * Если школу определить нельзя, профиль не стирается: роль и курс запоминаются
 * в pendingSchool, и приложение один раз просит выбрать школу.
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import type { Course, Profile, Role } from './profile';
import { clearProfile, loadProfile, saveProfile } from './storage';

import { appAlert } from '@/components/app-alert';
export interface PendingSchool {
  role: Role;
  course?: Course;
}

interface ProfileContextValue {
  profile: Profile | null;
  /** Нужно заново выбрать школу (старый профиль). */
  pendingSchool: PendingSchool | null;
  /** true, пока профиль читается из памяти при запуске. */
  isLoading: boolean;
  setProfile: (profile: Profile) => Promise<void>;
  resetProfile: () => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [pendingSchool, setPendingSchool] = useState<PendingSchool | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadProfile().then((loaded) => {
      if (loaded.kind === 'ok') {
        setProfileState(loaded.profile);
        // Старый формат, который перенёсся сам, — сразу пересохраняем в новом.
        if (loaded.migrated) saveProfile(loaded.profile).catch(() => {});
      } else if (loaded.kind === 'needs-school') {
        setPendingSchool(
          loaded.course === undefined ? { role: loaded.role } : { role: loaded.role, course: loaded.course },
        );
      }
      setIsLoading(false);
    });
  }, []);

  async function setProfile(next: Profile) {
    try {
      await saveProfile(next);
    } catch {
      appAlert(
        'Не удалось сохранить выбор',
        'Приложение будет работать, но после перезапуска спросит роль заново.',
      );
    }
    setPendingSchool(null);
    setProfileState(next);
  }

  async function resetProfile() {
    try {
      await clearProfile();
    } catch {
      // Не страшно: в памяти останется старый профиль, при следующем выборе он перезапишется.
    }
    setPendingSchool(null);
    setProfileState(null);
  }

  return (
    <ProfileContext.Provider value={{ profile, pendingSchool, isLoading, setProfile, resetProfile }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext);
  if (value === null) {
    throw new Error('useProfile нужно вызывать внутри ProfileProvider');
  }
  return value;
}
