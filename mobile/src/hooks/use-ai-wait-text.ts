/**
 * Подпись ожидания ответа ИИ, которая меняется со временем (см. chat/wait-text.ts).
 * active — идёт ли сейчас запрос; таймер работает только пока он идёт.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';

import { isRemoteServer, isServerWaking, subscribeServerWaking } from '@/api/fetch';
import { aiWaitText } from '@/chat/wait-text';

export function useAiWaitText(active: boolean, serverUrl: string | null, base: string): string {
  const waking = useSyncExternalStore(subscribeServerWaking, isServerWaking, isServerWaking);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    setElapsedMs(0);
    if (!active) return;
    const started = Date.now();
    const timer = setInterval(() => setElapsedMs(Date.now() - started), 1000);
    return () => clearInterval(timer);
  }, [active]);

  return aiWaitText({ elapsedMs, remote: serverUrl !== null && isRemoteServer(serverUrl), waking, base });
}
