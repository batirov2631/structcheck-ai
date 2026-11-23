/**
 * «Недавно открытые» документы норм: последние 10, хранятся на телефоне (AsyncStorage).
 * Ключ с префиксом structcheck. — его очищает «Сбросить все данные».
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { CATALOG } from './catalog';
import { parseRecent, pushRecent, serializeRecent } from './study';

const STORAGE_KEY = 'structcheck.recentNorms';
const KNOWN = new Set(CATALOG.documents.map((d) => d.id));

interface RecentNormsValue {
  recent: string[];
  markOpened: (id: string) => void;
  resetRecentInMemory: () => void;
}

const RecentNormsContext = createContext<RecentNormsValue | null>(null);

export function RecentNormsProvider({ children }: { children: ReactNode }) {
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((raw) => setRecent(parseRecent(raw, KNOWN)));
  }, []);

  function markOpened(id: string) {
    setRecent((current) => {
      const next = pushRecent(current, id);
      AsyncStorage.setItem(STORAGE_KEY, serializeRecent(next)).catch(() => {});
      return next;
    });
  }

  return (
    <RecentNormsContext.Provider value={{ recent, markOpened, resetRecentInMemory: () => setRecent([]) }}>
      {children}
    </RecentNormsContext.Provider>
  );
}

export function useRecentNorms(): RecentNormsValue {
  const value = useContext(RecentNormsContext);
  if (value === null) throw new Error('useRecentNorms нужно вызывать внутри RecentNormsProvider');
  return value;
}
