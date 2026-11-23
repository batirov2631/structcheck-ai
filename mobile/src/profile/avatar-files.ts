/**
 * Своё фото для аватара: выбрать (камера или галерея), обрезать в квадрат, сжать до 512 px
 * и сохранить в папку приложения (documents/avatars) — так оно не пропадёт после перезапуска.
 * expo-image-picker, expo-image-manipulator и expo-file-system есть в Expo Go.
 */

import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { isAvatarFileName, newAvatarFileName } from './identity';

export const AVATAR_PX = 512;

function avatarsDir(): Directory {
  return new Directory(Paths.document, 'avatars');
}

/** Адрес файла своего фото (путь к папке приложения берём каждый раз заново). */
export function avatarPhotoUri(file: string): string {
  return new File(avatarsDir(), file).uri;
}

export type PickAvatarResult =
  | { ok: true; file: string }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

export async function pickAvatarPhoto(source: 'camera' | 'library'): Promise<PickAvatarResult> {
  try {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        return { ok: false, cancelled: false, message: 'Нет доступа к камере. Разрешите: Настройки iPhone → Expo Go → Камера.' };
      }
    }
    // allowsEditing на iPhone показывает системную рамку обрезки — она всегда квадратная.
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
    const picked =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (picked.canceled || !picked.assets?.[0]) return { ok: false, cancelled: true };

    // На всякий случай дорезаем до квадрата по центру и уменьшаем до 512 px.
    const { uri, width, height } = picked.assets[0];
    const side = Math.min(width, height);
    const ctx = ImageManipulator.manipulate(uri);
    if (width !== height) {
      ctx.crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side });
    }
    if (side > AVATAR_PX) ctx.resize({ width: AVATAR_PX, height: AVATAR_PX });
    const img = await ctx.renderAsync();
    const saved = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

    const dir = avatarsDir();
    if (!dir.exists) dir.create({ intermediates: true });
    const file = newAvatarFileName();
    await new File(saved.uri).move(new File(dir, file));
    return { ok: true, file };
  } catch {
    return { ok: false, cancelled: false, message: 'Не удалось сохранить фото. Попробуйте ещё раз.' };
  }
}

/** Удалить файл своего фото (когда выбрали другой аватар). Ошибки не страшны. */
export function deleteAvatarPhoto(file: string): void {
  if (!isAvatarFileName(file)) return;
  try {
    const f = new File(avatarsDir(), file);
    if (f.exists) f.delete();
  } catch {
    // файл уже удалён — ничего страшного
  }
}

/** «Сбросить все данные»: удалить папку со своими фото. */
export function deleteAllAvatarPhotos(): void {
  try {
    const dir = avatarsDir();
    if (dir.exists) dir.delete();
  } catch {
    // нечего удалять
  }
}
