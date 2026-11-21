/**
 * Хранение профиля в памяти телефона (AsyncStorage). Без регистрации и без интернета.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseProfile, serializeProfile, type Profile } from './profile';

const STORAGE_KEY = 'structcheck.profile';

export async function loadProfile(): Promise<Profile | null> {
  try {
    return parseProfile(await AsyncStorage.getItem(STORAGE_KEY));
  } catch {
    // Память недоступна — ведём себя как при первом запуске.
    return null;
  }
}

export async function saveProfile(profile: Profile): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, serializeProfile(profile));
}

export async function clearProfile(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
