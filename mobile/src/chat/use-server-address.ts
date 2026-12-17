/**
 * Адрес сервера ИИ-чата с учётом настройки «Авто / Вручную».
 * Для «Авто» берём адрес, с которого Expo Go загрузил приложение (есть только в режиме разработки).
 */

import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { useSettings } from '@/settings/settings-context';

import { resolveServerAddress, webServerUrl, type ServerAddress } from './server-address';

/**
 * Установленное приложение (APK из EAS Build), а не Expo Go: в Expo Go executionEnvironment = 'storeClient'.
 * Веб-версия сюда не относится.
 */
export const IS_INSTALLED_APP = Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** Адрес сервера в интернете: задаётся при сборке (сайт — web:export, APK — eas.json). В Expo Go — нет. */
export const WEB_SERVER_URL = webServerUrl(Platform.OS, process.env.EXPO_PUBLIC_API_URL, __DEV__, IS_INSTALLED_APP);

export function expoHostUri(): string | undefined {
  return Constants.expoConfig?.hostUri ?? undefined;
}

export function useServerAddress(): ServerAddress {
  const { settings } = useSettings();
  return resolveServerAddress(settings.serverMode, settings.serverUrl, expoHostUri(), WEB_SERVER_URL);
}
