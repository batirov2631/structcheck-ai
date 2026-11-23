/**
 * Имя и аватар для всех экранов. При запуске читаются из памяти телефона (AsyncStorage),
 * ключ с префиксом structcheck. — его очищает «Сбросить все данные».
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { deleteAllAvatarPhotos, deleteAvatarPhoto } from './avatar-files';
import { normalizeName, readIdentity, serializeIdentity, type Avatar, type Identity } from './identity';

const STORAGE_KEY = 'structcheck.identity';

interface IdentityContextValue {
  identity: Identity | null;
  isLoading: boolean;
  /** Приветствие показали в этот запуск — «С возвращением» пока не нужно. */
  greetedThisSession: boolean;
  setName: (name: string) => Promise<void>;
  setAvatar: (avatar: Avatar) => Promise<void>;
  markWelcomed: () => Promise<void>;
  resetIdentityInMemory: () => void;
}

const IdentityContext = createContext<IdentityContextValue | null>(null);

export function IdentityProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [greetedThisSession, setGreeted] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => setIdentity(readIdentity(raw)))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  async function save(next: Identity) {
    setIdentity(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, serializeIdentity(next));
    } catch {
      // Не сохранилось — после перезапуска приложение спросит имя ещё раз.
    }
  }

  async function setName(name: string) {
    const clean = normalizeName(name);
    await save(identity ? { ...identity, name: clean } : { name: clean, avatar: null, welcomed: false });
  }

  async function setAvatar(avatar: Avatar) {
    if (!identity) return;
    const old = identity.avatar;
    // Старое своё фото больше не нужно.
    if (old?.kind === 'photo' && !(avatar.kind === 'photo' && avatar.file === old.file)) deleteAvatarPhoto(old.file);
    await save({ ...identity, avatar });
  }

  async function markWelcomed() {
    if (!identity) return;
    setGreeted(true);
    await save({ ...identity, welcomed: true });
  }

  /** Ключ уже удалён resetAllAppData — убираем файлы фото и состояние. */
  function resetIdentityInMemory() {
    deleteAllAvatarPhotos();
    setIdentity(null);
    setGreeted(false);
  }

  return (
    <IdentityContext.Provider
      value={{ identity, isLoading, greetedThisSession, setName, setAvatar, markWelcomed, resetIdentityInMemory }}>
      {children}
    </IdentityContext.Provider>
  );
}

export function useIdentity(): IdentityContextValue {
  const value = useContext(IdentityContext);
  if (value === null) throw new Error('useIdentity нужно вызывать внутри IdentityProvider');
  return value;
}
