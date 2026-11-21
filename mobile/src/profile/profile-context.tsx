/**
 * Общий доступ к профилю для всех экранов.
 * При запуске читает профиль из памяти телефона, дальше хранит его в состоянии React.
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import type { Profile } from './profile';
import { clearProfile, loadProfile, saveProfile } from './storage';

interface ProfileContextValue {
  profile: Profile | null;
  /** true, пока профиль читается из памяти при запуске. */
  isLoading: boolean;
  setProfile: (profile: Profile) => Promise<void>;
  resetProfile: () => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadProfile().then((saved) => {
      setProfileState(saved);
      setIsLoading(false);
    });
  }, []);

  async function setProfile(next: Profile) {
    try {
      await saveProfile(next);
    } catch {
      Alert.alert(
        'Не удалось сохранить выбор',
        'Приложение будет работать, но после перезапуска спросит роль заново.',
      );
    }
    setProfileState(next);
  }

  async function resetProfile() {
    try {
      await clearProfile();
    } catch {
      // Не страшно: в памяти останется старый профиль, при следующем выборе он перезапишется.
    }
    setProfileState(null);
  }

  return (
    <ProfileContext.Provider value={{ profile, isLoading, setProfile, resetProfile }}>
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
