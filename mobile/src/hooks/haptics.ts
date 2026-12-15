/**
 * Лёгкая вибрация (expo-haptics, есть в Expo Go):
 *  tick    — отметка галочки, звёздочка, выбор дня, смена вкладки;
 *  light   — нажатие «Проверить», «Сохранить», переключатели;
 *  success — сохранение, установка кода, добавление дела, балка проходит;
 *  warning — балка не проходит;
 *  error   — неверный PIN-код, коды не совпали.
 * Если тактильные сигналы выключены в настройках iPhone, iOS сама ничего не делает.
 * «Уменьшить движение» вибрацию не выключает — это не движение.
 * Ошибки (например, в веб-версии) молча игнорируем — вибрация не обязательна.
 */

import * as Haptics from 'expo-haptics';

export const haptic = {
  tick() {
    Haptics.selectionAsync().catch(() => {});
  },
  light() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  success() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
  warning() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },
  error() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  },
};
