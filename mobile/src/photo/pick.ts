/**
 * Выбор фото (камера или галерея) и сжатие перед отправкой.
 * expo-image-picker и expo-image-manipulator — есть в Expo Go.
 * Фото уменьшается до 1600 px по длинной стороне и сохраняется в JPEG (качество 0,7):
 * так оно уходит на сервер быстро и не тратит лишний лимит Gemini.
 */

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export const MAX_SIDE_PX = 1600;
const JPEG_QUALITY = 0.7;

export type PickResult =
  | { ok: true; base64: string; mimeType: 'image/jpeg' }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

export async function pickPhoto(requested: 'camera' | 'library'): Promise<PickResult> {
  // Веб-версия: всегда выбор файла — на iPhone в нём есть «Снять фото»; запрос доступа к камере
  // из браузера ведёт себя по-разному и не нужен.
  const source = Platform.OS === 'web' ? 'library' : requested;
  try {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        return {
          ok: false,
          cancelled: false,
          message: 'Нет доступа к камере. Разрешите: Настройки iPhone → Expo Go → Камера.',
        };
      }
    }

    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
    const picked =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (picked.canceled || !picked.assets?.[0]) return { ok: false, cancelled: true };

    const asset = picked.assets[0];
    const context = ImageManipulator.manipulate(asset.uri);
    if (Math.max(asset.width, asset.height) > MAX_SIDE_PX) {
      context.resize(asset.width >= asset.height ? { width: MAX_SIDE_PX } : { height: MAX_SIDE_PX });
    }
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
    if (!saved.base64) return { ok: false, cancelled: false, message: 'Не удалось подготовить фото. Попробуйте ещё раз.' };

    return { ok: true, base64: saved.base64, mimeType: 'image/jpeg' };
  } catch {
    return { ok: false, cancelled: false, message: 'Не удалось открыть фото. Попробуйте ещё раз.' };
  }
}
