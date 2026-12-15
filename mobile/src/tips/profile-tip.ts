/**
 * Подсказка «Здесь профиль и настройки» у аватарки (2026-12-16): показывается один раз после входа.
 * Что подсказку уже показали — хранится на телефоне (AsyncStorage, ключ structcheck.tips;
 * «Сбросить все данные» удаляет и его). В Профиле — «Показать подсказки снова».
 * Одно общее состояние на все аватарки (4 вкладки): закрыли на одной — пропала везде.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

export const TIPS_STORAGE_KEY = 'structcheck.tips';

/** null — ещё не прочитали из хранилища (подсказку не показываем, чтобы не мигала). */
let shown: boolean | null = null;
let loading = false;
const listeners = new Set<() => void>();

function set(value: boolean) {
  shown = value;
  for (const l of listeners) l();
}

/** Разбор сохранённого значения: показывали — только при {"profileTip":true}. */
export function parseTips(raw: string | null): { profileTip: boolean } {
  try {
    const data: unknown = raw === null ? null : JSON.parse(raw);
    return { profileTip: typeof data === 'object' && data !== null && (data as { profileTip?: unknown }).profileTip === true };
  } catch {
    return { profileTip: false };
  }
}

function load() {
  if (shown !== null || loading) return;
  loading = true;
  AsyncStorage.getItem(TIPS_STORAGE_KEY)
    .then((raw) => set(parseTips(raw).profileTip))
    .catch(() => set(false))
    .finally(() => {
      loading = false;
    });
}

/** Подсказку уже показали (или закрыли)? null — ещё загружается. */
export function useProfileTipShown(): boolean | null {
  useEffect(load, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => shown,
    () => shown,
  );
}

/** «Понятно»: больше не показывать. */
export function markProfileTipShown(): void {
  set(true);
  AsyncStorage.setItem(TIPS_STORAGE_KEY, JSON.stringify({ profileTip: true })).catch(() => {});
}

/** «Показать подсказки снова» (Профиль): подсказка появится при возврате на вкладку. */
export function resetTips(): void {
  set(false);
  AsyncStorage.removeItem(TIPS_STORAGE_KEY).catch(() => {});
}
