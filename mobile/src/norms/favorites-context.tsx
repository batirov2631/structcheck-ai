/**
 * Избранные документы норм для всех экранов. Хранятся на телефоне (AsyncStorage).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { CATALOG } from './catalog';
import { parseFavorites, serializeFavorites, toggleFavorite } from './favorites';

const STORAGE_KEY = 'structcheck.favorites';
const KNOWN_IDS = CATALOG.documents.map((d) => d.id);

interface FavoritesContextValue {
  favorites: string[];
  isLoading: boolean;
  isFavorite: (id: string) => boolean;
  toggle: (id: string) => void;
  /** После «Сбросить всё»: очистить в памяти. */
  resetFavoritesInMemory: () => void;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((raw) => {
        setFavorites(parseFavorites(raw, KNOWN_IDS));
        setIsLoading(false);
      });
  }, []);

  const value: FavoritesContextValue = {
    favorites,
    isLoading,
    isFavorite: (id) => favorites.includes(id),
    toggle: (id) => {
      const next = toggleFavorite(favorites, id);
      setFavorites(next);
      AsyncStorage.setItem(STORAGE_KEY, serializeFavorites(next)).catch(() => {});
    },
    resetFavoritesInMemory: () => setFavorites([]),
  };

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  const value = useContext(FavoritesContext);
  if (value === null) throw new Error('useFavorites нужно вызывать внутри FavoritesProvider');
  return value;
}
