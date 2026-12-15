import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { addToHistory, CALC_HISTORY_KEY, parseHistory, serializeHistory, type CalcHistoryEntry } from './calc-history';

/** История калькулятора с сохранением на телефоне. */
export function useCalcHistory() {
  const [items, setItems] = useState<CalcHistoryEntry[]>([]);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(CALC_HISTORY_KEY)
      .then((raw) => {
        if (alive) setItems(parseHistory(raw));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const save = (next: CalcHistoryEntry[]) => {
    AsyncStorage.setItem(CALC_HISTORY_KEY, serializeHistory(next)).catch(() => {});
    return next;
  };

  const add = useCallback((entry: CalcHistoryEntry) => setItems((list) => save(addToHistory(list, entry))), []);
  const clear = useCallback(() => setItems(() => save([])), []);

  return { items, add, clear };
}
