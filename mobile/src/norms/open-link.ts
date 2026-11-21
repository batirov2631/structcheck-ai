/**
 * Открыть ссылку-источник в браузере (Safari внутри приложения).
 * Это единственное место в разделе норм, где нужен интернет.
 * Если ссылку открыть нельзя — показываем понятное сообщение, а не молчим.
 */

import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import { toOpenableUrl } from './catalog';

export async function openLink(url: string): Promise<void> {
  const openable = toOpenableUrl(url);
  if (openable === null) {
    Alert.alert(
      'Ссылка записана с ошибкой',
      `Эту ссылку нельзя открыть. Её нужно исправить в каталоге норм:\n\n${url}`,
    );
    return;
  }

  try {
    const result = await WebBrowser.openBrowserAsync(openable);
    if (result.type === WebBrowser.WebBrowserResultType.LOCKED) {
      Alert.alert('Браузер уже открыт', 'Закройте предыдущую страницу и попробуйте ещё раз.');
    }
  } catch {
    Alert.alert(
      'Не удалось открыть ссылку',
      'Проверьте подключение к интернету и попробуйте ещё раз. Если не помогает — сайт может быть недоступен.',
    );
  }
}
