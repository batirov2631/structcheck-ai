/**
 * Отправка фото на локальный сервер (/api/extract) и разбор ответа.
 * fetch передаётся параметром, чтобы тесты не ходили в сеть.
 */

import { aiTimeoutMs, apiFetch } from '../api/fetch';
import { UNREACHABLE_MESSAGE } from '../chat/client';
import type { ExtractedField } from './apply';

export interface ExtractPayload {
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png';
  calcId: string;
  calcTitle: string;
  fields: { key: string; label: string; units: string[]; kind?: 'number' | 'text'; options?: string[] }[];
}

export type ExtractOutcome =
  | { ok: true; fields: Record<string, ExtractedField> }
  | { ok: false; message: string };

export async function extractFromPhoto(
  serverUrl: string,
  payload: ExtractPayload,
  fetchFn: typeof fetch = apiFetch,
  // Две модели по очереди (35 с + 40 с) плюс загрузка фото.
  timeoutMs = aiTimeoutMs(serverUrl),
): Promise<ExtractOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(`${serverUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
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
    const fields = (data as { fields?: unknown } | null)?.fields;
    if (fields && typeof fields === 'object') return { ok: true, fields: fields as Record<string, ExtractedField> };
    return { ok: false, message: 'Не удалось распознать данные на фото.' };
  }

  const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
  return {
    ok: false,
    message: typeof message === 'string' ? message : `Сервер ответил ошибкой ${res.status}. Проверьте адрес сервера.`,
  };
}
