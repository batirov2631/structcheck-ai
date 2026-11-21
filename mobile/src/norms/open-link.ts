/**
 * Открыть ссылку-источник в браузере (Safari внутри приложения).
 * Это единственное место в разделе норм, где нужен интернет.
 */

import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import { browserUrl } from './catalog';

export async function openLink(url: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(browserUrl(url));
  } catch {
    Alert.alert(
      'Не удалось открыть ссылку',
      'Проверьте подключение к интернету и попробуйте ещё раз.',
    );
  }
}
