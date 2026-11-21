/**
 * Лёгкая вибрация (expo-haptics, есть в Expo Go):
 *  tick    — отметка галочки, звёздочка;
 *  success — сохранение, установка кода, добавление дела;
 *  error   — неверный PIN-код, коды не совпали.
 * Если тактильные сигналы выключены в настройках iPhone, iOS сама ничего не делает.
 * Ошибки (например, в веб-версии) молча игнорируем — вибрация не обязательна.
 */

import * as Haptics from 'expo-haptics';

export const haptic = {
  tick() {
    Haptics.selectionAsync().catch(() => {});
  },
  success() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
  error() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  },
};
