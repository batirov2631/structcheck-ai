/**
 * Расчёт, прикреплённый к ИИ-чату («Задать вопрос по этому расчёту»).
 * Живёт, пока открыто приложение; на телефон не сохраняется. В чате — плашка «📎 …» с крестиком.
 * Сводка уходит на сервер вместе с вопросом (только данные расчёта, без имени и ФИО).
 */

import { useSyncExternalStore } from 'react';

export interface AttachedCalc {
  /** «Балка 30Б1 · S275 · не проходит». */
  label: string;
  /** Сводка расчёта для ИИ (до 3000 знаков). */
  context: string;
}

let current: AttachedCalc | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function attachCalc(calc: AttachedCalc): void {
  current = calc;
  emit();
}

export function detachCalc(): void {
  if (current === null) return;
  current = null;
  emit();
}

export function getAttachedCalc(): AttachedCalc | null {
  return current;
}

export function subscribeAttachedCalc(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAttachedCalc(): AttachedCalc | null {
  return useSyncExternalStore(subscribeAttachedCalc, getAttachedCalc, getAttachedCalc);
}
