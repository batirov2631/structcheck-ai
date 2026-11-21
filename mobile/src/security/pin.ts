/**
 * PIN-код для входа. Защита от случайного доступа (кто-то взял телефон),
 * а не банковская безопасность: 4 цифры, без ограничения попыток.
 * Здесь только чистые проверки, хранение — в pin-storage.ts.
 */

export const PIN_LENGTH = 4;

/** Ровно 4 цифры. */
export function isValidPin(value: string): boolean {
  return /^\d{4}$/.test(value);
}

export type PinConfirmResult =
  | { ok: true; pin: string }
  | { ok: false; reason: 'invalid' | 'mismatch' };

/** Проверка при установке кода: первый и второй ввод должны совпасть. */
export function confirmPin(first: string, second: string): PinConfirmResult {
  if (!isValidPin(first) || !isValidPin(second)) return { ok: false, reason: 'invalid' };
  if (first !== second) return { ok: false, reason: 'mismatch' };
  return { ok: true, pin: first };
}
