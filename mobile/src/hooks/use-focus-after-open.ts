/**
 * Фокус поля после того, как окно снизу доехало: клавиатура не выезжает одновременно с окном
 * и не дёргает экран. Ждём событие навигации transitionEnd; если его нет (веб, «Уменьшить движение»
 * без анимации) — фокус через FALLBACK_MS. Фокус ставится один раз.
 */

import { useNavigation } from 'expo-router';
import { useEffect, useRef, type RefObject } from 'react';

const FALLBACK_MS = 600;

export function useFocusAfterOpen(ref: RefObject<{ focus(): void } | null>, enabled: boolean) {
  const navigation = useNavigation();
  const done = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    const focus = () => {
      if (done.current) return;
      done.current = true;
      ref.current?.focus();
    };
    // transitionEnd есть у стека; у других навигаторов — только запасной таймер.
    const unsubscribe = (navigation as unknown as {
      addListener: (e: 'transitionEnd', cb: (ev: { data?: { closing?: boolean } }) => void) => () => void;
    }).addListener('transitionEnd', (ev) => {
      if (!ev.data?.closing) focus();
    });
    const timer = setTimeout(focus, FALLBACK_MS);
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [enabled, navigation, ref]);
}
