import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { loadCalcMode, saveCalcMode, type CalcMode } from './calc-layout';

/** Режим калькулятора «Обычный | Инженерный», запоминается на телефоне. `ready` — прочитан из памяти. */
export function useCalcMode() {
  const [mode, setModeState] = useState<CalcMode>('basic');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    loadCalcMode(AsyncStorage).then((m) => {
      if (!alive) return;
      setModeState(m);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const setMode = useCallback((m: CalcMode) => {
    setModeState(m);
    saveCalcMode(AsyncStorage, m);
  }, []);

  return { mode, setMode, ready };
}
