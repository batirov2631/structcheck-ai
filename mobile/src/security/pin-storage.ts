/**
 * Хранение PIN-кода в expo-secure-store (на iPhone — Связка ключей, Keychain).
 * Сам код наружу не отдаём: только «есть ли код» и «совпадает ли введённый».
 */

import * as SecureStore from 'expo-secure-store';

import { isValidPin } from './pin';

const PIN_KEY = 'structcheck.pin';

export async function hasPin(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(PIN_KEY)) !== null;
  } catch {
    return false;
  }
}

export async function checkPin(entered: string): Promise<boolean> {
  const saved = await SecureStore.getItemAsync(PIN_KEY);
  return saved !== null && saved === entered;
}

export async function savePin(pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('PIN-код должен состоять из 4 цифр');
  await SecureStore.setItemAsync(PIN_KEY, pin);
}

export async function deletePin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_KEY);
}
