/**
 * Состояние PIN-кода для всех экранов: включён ли код и заблокировано ли приложение.
 * Код спрашивается только при запуске приложения.
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { useFavorites } from '@/norms/favorites-context';
import { useRecentNorms } from '@/norms/recent-context';
import { useIdentity } from '@/profile/identity-context';
import { useProfile } from '@/profile/profile-context';
import { useLessons } from '@/schedule/lessons-context';
import { useSettings } from '@/settings/settings-context';
import { useTasks } from '@/today/tasks-context';

import { checkPin, deletePin, hasPin as loadHasPin, savePin } from './pin-storage';
import { resetAllAppData } from './reset-all-data';

interface PinContextValue {
  /** true, пока при запуске проверяем, задан ли код. */
  isLoading: boolean;
  /** Включён ли вход по коду. */
  hasPin: boolean;
  /** Показывать ли экран ввода кода. */
  isLocked: boolean;
  /** Проверить введённый код. При совпадении приложение разблокируется. */
  unlock: (entered: string) => Promise<boolean>;
  enablePin: (pin: string) => Promise<void>;
  disablePin: () => Promise<void>;
  /** «Забыли код»: удалить код и все данные приложения. */
  resetEverything: () => Promise<void>;
}

const PinContext = createContext<PinContextValue | null>(null);

export function PinProvider({ children }: { children: ReactNode }) {
  const { resetProfile } = useProfile();
  const { resetIdentityInMemory } = useIdentity();
  const { resetSettingsInMemory } = useSettings();
  const { resetLessonsInMemory } = useLessons();
  const { resetTasksInMemory } = useTasks();
  const { resetFavoritesInMemory } = useFavorites();
  const { resetRecentInMemory } = useRecentNorms();
  const [isLoading, setIsLoading] = useState(true);
  const [hasPin, setHasPin] = useState(false);
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    loadHasPin().then((exists) => {
      setHasPin(exists);
      setIsLocked(exists);
      setIsLoading(false);
    });
  }, []);

  async function unlock(entered: string) {
    const ok = await checkPin(entered);
    if (ok) setIsLocked(false);
    return ok;
  }

  async function enablePin(pin: string) {
    await savePin(pin);
    setHasPin(true);
  }

  async function disablePin() {
    await deletePin();
    setHasPin(false);
  }

  async function resetEverything() {
    await resetAllAppData();
    await resetProfile();
    resetIdentityInMemory();
    resetSettingsInMemory();
    resetLessonsInMemory();
    resetTasksInMemory();
    resetFavoritesInMemory();
    resetRecentInMemory();
    setHasPin(false);
    setIsLocked(false);
  }

  return (
    <PinContext.Provider
      value={{ isLoading, hasPin, isLocked, unlock, enablePin, disablePin, resetEverything }}>
      {children}
    </PinContext.Provider>
  );
}

export function usePin(): PinContextValue {
  const value = useContext(PinContext);
  if (value === null) throw new Error('usePin нужно вызывать внутри PinProvider');
  return value;
}
