/**
 * Адрес сервера ИИ-чата с учётом настройки «Авто / Вручную».
 * Для «Авто» берём адрес, с которого Expo Go загрузил приложение (есть только в режиме разработки).
 */

import Constants from 'expo-constants';

import { useSettings } from '@/settings/settings-context';

import { resolveServerAddress, type ServerAddress } from './server-address';

export function expoHostUri(): string | undefined {
  return Constants.expoConfig?.hostUri ?? undefined;
}

export function useServerAddress(): ServerAddress {
  const { settings } = useSettings();
  return resolveServerAddress(settings.serverMode, settings.serverUrl, expoHostUri());
}
