/**
 * Подпись, пока ждём ответ ИИ. Первый ответ после перерыва бывает долгим:
 *  - сервер в интернете (Render, https://) после 15 минут простоя просыпается около минуты и всё это время
 *    держит запрос без ответа — баннер «Сервер ИИ запускается» (api/fetch.ts) тогда не появляется;
 *  - Gemini на бесплатном тарифе бывает перегружен, и сервер пробует запасную модель.
 * Поэтому через несколько секунд объясняем, почему долго и сколько ждать.
 */

/** Через сколько секунд объяснять, почему долго. */
export const SLOW_AFTER_MS = 8_000;
/** Через сколько — «всё ещё жду». */
export const VERY_SLOW_AFTER_MS = 45_000;

export function aiWaitText(opts: { elapsedMs: number; remote: boolean; waking: boolean; base: string }): string {
  const { elapsedMs, remote, waking, base } = opts;
  if (waking) return 'Сервер ИИ просыпается, до 1 минуты…';
  if (elapsedMs < SLOW_AFTER_MS) return base;
  if (elapsedMs < VERY_SLOW_AFTER_MS) {
    return remote
      ? `${base} Первый ответ после перерыва дольше: сервер просыпается, до 1 минуты.`
      : `${base} Gemini отвечает дольше обычного — подождите.`;
  }
  return 'Всё ещё жду ответ. Если Gemini перегружен, сервер пробует запасную модель — до 2 минут.';
}
