/**
 * Хранение профиля в памяти телефона (AsyncStorage). Без регистрации и без интернета.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { readProfile, serializeProfile, type Profile, type ProfileLoad } from './profile';

const STORAGE_KEY = 'structcheck.profile';

export async function loadProfile(): Promise<ProfileLoad> {
  try {
    return readProfile(await AsyncStorage.getItem(STORAGE_KEY));
  } catch {
    // Память недоступна — ведём себя как при первом запуске.
    return { kind: 'none' };
  }
}

export async function saveProfile(profile: Profile): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, serializeProfile(profile));
}

export async function clearProfile(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
