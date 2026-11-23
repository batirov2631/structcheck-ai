/**
 * Какие документы норм проиндексированы для ИИ на сервере ноутбука. Спрашиваем один раз за запуск
 * приложения (для каждого адреса сервера); при ошибке — можно повторить.
 */

import { useCallback, useEffect, useState } from 'react';

import { useServerAddress } from '@/chat/use-server-address';

import { fetchIndexed } from './ai-client';

export type IndexedState =
  | { status: 'loading' }
  | { status: 'no-server'; message: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; ready: boolean; docIds: Set<string> };

const cache = new Map<string, { ready: boolean; docIds: Set<string> }>();

export function useIndexedDocs(): { state: IndexedState; retry: () => void; serverUrl: string | null } {
  const address = useServerAddress();
  const url = address.ok ? address.url : null;
  const [state, setState] = useState<IndexedState>(() => {
    if (!address.ok) return { status: 'no-server', message: address.message };
    const hit = cache.get(address.url);
    return hit ? { status: 'ready', ...hit } : { status: 'loading' };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (url === null) return;
    const hit = cache.get(url);
    if (hit) {
      setState({ status: 'ready', ...hit });
      return;
    }
    let alive = true;
    setState({ status: 'loading' });
    fetchIndexed(url).then((r) => {
      if (!alive) return;
      if (!r.ok) {
        setState({ status: 'error', message: r.message });
        return;
      }
      const value = { ready: r.ready, docIds: new Set(r.docIds) };
      cache.set(url, value);
      setState({ status: 'ready', ...value });
    });
    return () => {
      alive = false;
    };
  }, [url, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { state, retry, serverUrl: url };
}
