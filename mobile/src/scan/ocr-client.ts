/**
 * «Распознать текст»: фото страницы → локальный сервер (/api/ocr) → Gemini → текст.
 * fetch передаётся параметром, чтобы тесты не ходили в сеть.
 */

import { aiTimeoutMs, apiFetch } from '../api/fetch';
import { UNREACHABLE_MESSAGE } from '../chat/client';

export type OcrOutcome = { ok: true; text: string } | { ok: false; message: string };

export async function recognizeText(
  serverUrl: string,
  photo: { base64: string; mimeType: 'image/jpeg' | 'image/png' },
  fetchFn: typeof fetch = apiFetch,
  // Две модели по очереди (35 с + 40 с) плюс загрузка фото.
  timeoutMs = aiTimeoutMs(serverUrl),
): Promise<OcrOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(`${serverUrl}/api/ocr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: photo.base64, mimeType: photo.mimeType }),
      signal: controller.signal,
    });
  } catch (e) {
    return {
      ok: false,
      message:
        (e as Error)?.name === 'AbortError' ? 'Распознавание идёт слишком долго. Попробуйте ещё раз.' : UNREACHABLE_MESSAGE,
    };
  } finally {
    clearTimeout(timer);
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // не JSON — ниже общая ошибка
  }

  if (res.ok) {
    const text = (data as { text?: unknown } | null)?.text;
    if (typeof text === 'string' && text.trim() !== '') return { ok: true, text };
    return { ok: false, message: 'Не удалось распознать текст.' };
  }

  // 404 — запущен старый сервер (без /api/ocr) или адрес не наш.
  if (res.status === 404) {
    return { ok: false, message: 'Сервер не знает «Распознать текст». Перезапустите npm run dev (или проверьте адрес сервера).' };
  }
  const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
  return {
    ok: false,
    message: typeof message === 'string' ? message : `Сервер ответил ошибкой ${res.status}. Проверьте адрес сервера.`,
  };
}
