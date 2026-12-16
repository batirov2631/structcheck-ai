import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { addToHistory, CALC_HISTORY_KEY, parseHistory, serializeHistory, type CalcHistoryEntry } from './calc-history';

/**
 * История калькулятора — одна на всё приложение (калькулятор и «Решение по фото» пишут в неё оба):
 * список в памяти + сохранение на телефоне. Оба экрана видят изменения сразу, без гонок.
 */
let items: CalcHistoryEntry[] = [];
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: CalcHistoryEntry[]) {
  items = next;
  for (const l of listeners) l();
}

function ensureLoaded(): Promise<void> {
  loaded ??= AsyncStorage.getItem(CALC_HISTORY_KEY)
    .then((raw) => publish(parseHistory(raw)))
    .catch(() => {});
  return loaded;
}

function persist() {
  AsyncStorage.setItem(CALC_HISTORY_KEY, serializeHistory(items)).catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => items;

export function useCalcHistory() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot);

  useEffect(() => {
    ensureLoaded();
  }, []);

  const add = useCallback((entry: CalcHistoryEntry) => {
    // Дописываем после чтения из памяти телефона, чтобы не затереть старые записи.
    ensureLoaded().then(() => {
      publish(addToHistory(items, entry));
      persist();
    });
  }, []);

  const clear = useCallback(() => {
    ensureLoaded().then(() => {
      publish([]);
      persist();
    });
  }, []);

  /** Перечитать с телефона (после «Сбросить все данные»). */
  const reload = useCallback(() => {
    loaded = null;
    ensureLoaded();
  }, []);

  return { items: list, add, clear, reload };
}
