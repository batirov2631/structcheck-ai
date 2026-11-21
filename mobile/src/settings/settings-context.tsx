/**
 * Настройки для всех экранов. Хранятся на телефоне (AsyncStorage).
 * Тема применяется через Appearance.setColorScheme — сразу ко всему приложению,
 * включая шапки, переключатели, диалоги, вкладки и экран PIN-кода.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Appearance } from 'react-native';

import {
  DEFAULT_SETTINGS,
  parseSettings,
  serializeSettings,
  type Settings,
  type ThemePreference,
} from './settings';

const STORAGE_KEY = 'structcheck.settings';

function applyTheme(theme: ThemePreference) {
  Appearance.setColorScheme(theme === 'system' ? 'auto' : theme);
}

interface SettingsContextValue {
  settings: Settings;
  isLoading: boolean;
  updateSettings: (patch: Partial<Settings>) => void;
  /** После «Сбросить всё»: вернуть значения по умолчанию в памяти. */
  resetSettingsInMemory: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((raw) => {
        const loaded = parseSettings(raw);
        applyTheme(loaded.theme);
        setSettings(loaded);
        setIsLoading(false);
      });
  }, []);

  function updateSettings(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    if (patch.theme !== undefined) applyTheme(next.theme);
    AsyncStorage.setItem(STORAGE_KEY, serializeSettings(next)).catch(() => {
      // Не сохранилось — настройка работает до перезапуска приложения.
    });
  }

  function resetSettingsInMemory() {
    setSettings(DEFAULT_SETTINGS);
    applyTheme(DEFAULT_SETTINGS.theme);
  }

  return (
    <SettingsContext.Provider value={{ settings, isLoading, updateSettings, resetSettingsInMemory }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (value === null) throw new Error('useSettings нужно вызывать внутри SettingsProvider');
  return value;
}
