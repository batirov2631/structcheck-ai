/**
 * Веб-версия: своего фото для аватара нет (оно хранится файлом в папке приложения — в браузере её нет).
 * Кнопка «Загрузить своё фото» в вебе скрыта; доступны готовые аватары и буква.
 * Эта заглушка заменяет avatar-files.ts в браузере (Metro берёт *.web.ts).
 */

export const AVATAR_PX = 512;

export function avatarPhotoUri(_file: string): string {
  return '';
}

export type PickAvatarResult =
  | { ok: true; file: string }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

export async function pickAvatarPhoto(_source: 'camera' | 'library'): Promise<PickAvatarResult> {
  return { ok: false, cancelled: false, message: 'Своё фото для аватара доступно только в приложении на телефоне.' };
}

export function deleteAvatarPhoto(_file: string): void {}

export function deleteAllAvatarPhotos(): void {}
