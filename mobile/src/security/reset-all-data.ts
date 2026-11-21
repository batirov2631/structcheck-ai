/**
 * «Забыли код → Сбросить»: удаляет PIN-код и все данные приложения на телефоне.
 * Удаляем только свои ключи (начинаются с «structcheck.»), чтобы не задеть
 * другие проекты, открытые в том же Expo Go.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { deletePin } from './pin-storage';

export const APP_STORAGE_PREFIX = 'structcheck.';

export async function resetAllAppData(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const ours = keys.filter((k) => k.startsWith(APP_STORAGE_PREFIX));
  if (ours.length > 0) await AsyncStorage.multiRemove(ours);
  await deletePin();
}
