/**
 * Адрес сервера ИИ-чата с учётом настройки «Авто / Вручную».
 * Для «Авто» берём адрес, с которого Expo Go загрузил приложение (есть только в режиме разработки).
 */

import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { useSettings } from '@/settings/settings-context';

import { resolveServerAddress, webServerUrl, type ServerAddress } from './server-address';

/** Адрес сервера в интернете для веб-версии: задаётся при сборке (npx expo export), в Expo Go — нет. */
export const WEB_SERVER_URL = webServerUrl(Platform.OS, process.env.EXPO_PUBLIC_API_URL, __DEV__);

export function expoHostUri(): string | undefined {
  return Constants.expoConfig?.hostUri ?? undefined;
}

export function useServerAddress(): ServerAddress {
  const { settings } = useSettings();
  return resolveServerAddress(settings.serverMode, settings.serverUrl, expoHostUri(), WEB_SERVER_URL);
}
