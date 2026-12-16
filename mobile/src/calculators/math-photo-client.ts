/**
 * Калькулятор «С фото»: фото → сервер (/api/math-photo) → {expression, type, readable}.
 * ИИ только переписывает выражение; считает калькулятор (expression.ts).
 * Уравнение или задача — «Решить с ИИ»: вопрос в режиме «Любой вопрос» (/api/chat, mode: general).
 * fetch передаётся параметром, чтобы тесты не ходили в сеть.
 */

import { aiTimeoutMs, apiFetch } from '../api/fetch';
import { sendChat, UNREACHABLE_MESSAGE, type ChatOutcome } from '../chat/client';
import { parseSolveBody, type MathSolution } from './verify-solution';

export type MathKind = 'expression' | 'equation' | 'other';

export type MathPhotoOutcome =
  | { ok: true; readable: true; expression: string; type: MathKind }
  | { ok: true; readable: false }
  | { ok: false; message: string };

export const UNREADABLE_PHOTO_MESSAGE = 'Не удалось распознать, сфотографируйте ближе';
export const AI_SOLUTION_NOTICE = 'Решение ИИ — проверьте';

/** Ответ сервера → результат для экрана. Всё непонятное — «не удалось распознать». */
export function parseMathPhotoBody(data: unknown): MathPhotoOutcome {
  if (typeof data !== 'object' || data === null) return { ok: true, readable: false };
  const d = data as Record<string, unknown>;
  const expression = typeof d.expression === 'string' ? d.expression.trim() : '';
  const type: MathKind = d.type === 'expression' || d.type === 'equation' || d.type === 'other' ? d.type : 'other';
  if (d.readable !== true || expression === '' || expression.length > 200) return { ok: true, readable: false };
  return { ok: true, readable: true, expression, type };
}

export async function recognizeMathPhoto(
  serverUrl: string,
  payload: { imageBase64: string; mimeType: 'image/jpeg' | 'image/png' },
  fetchFn: typeof fetch = apiFetch,
  timeoutMs = aiTimeoutMs(serverUrl),
): Promise<MathPhotoOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(`${serverUrl}/api/math-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (e) {
    return { ok: false, message: (e as Error)?.name === 'AbortError' ? 'Распознавание идёт слишком долго. Попробуйте ещё раз.' : UNREACHABLE_MESSAGE };
  } finally {
    clearTimeout(timer);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // не JSON — ниже общая ошибка
  }
  if (res.ok) return parseMathPhotoBody(data);
  if (res.status === 404) return { ok: false, message: 'Сервер ИИ старой версии: перезапустите его (npm run dev или npm run demo).' };
  const err = (data as { error?: { code?: unknown; message?: unknown } } | null)?.error;
  if (err?.code === 'UNREADABLE') return { ok: true, readable: false };
  return { ok: false, message: typeof err?.message === 'string' ? err.message : `Сервер ответил ошибкой ${res.status}.` };
}

/** Вопрос для «Решить с ИИ»: решение по шагам, без лишнего. */
export function solveQuestion(expression: string): string {
  return `Реши по шагам и коротко объясни каждый шаг: ${expression}`;
}

export function solveWithAi(
  serverUrl: string,
  expression: string,
  who: { role: 'student' | 'specialist'; group: string },
  fetchFn: typeof fetch = apiFetch,
): Promise<ChatOutcome> {
  return sendChat(serverUrl, { question: solveQuestion(expression), role: who.role, group: who.group, history: [], mode: 'general' }, fetchFn);
}

/**
 * «Решение по фото»: пример текстом → шаги и итог строго JSON (/api/math-solve).
 * Итог проверяет код (verify-solution.ts).
 */
export async function solveMath(
  serverUrl: string,
  payload: { problem: string; type: MathKind },
  fetchFn: typeof fetch = apiFetch,
  timeoutMs = aiTimeoutMs(serverUrl),
): Promise<{ ok: true; solution: MathSolution } | { ok: false; message: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(`${serverUrl}/api/math-solve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (e) {
    return { ok: false, message: (e as Error)?.name === 'AbortError' ? 'ИИ решает слишком долго. Попробуйте ещё раз.' : UNREACHABLE_MESSAGE };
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
    const solution = parseSolveBody(data);
    return solution ? { ok: true, solution } : { ok: false, message: 'ИИ ответил не по форме. Попробуйте ещё раз.' };
  }
  if (res.status === 404) return { ok: false, message: 'Сервер ИИ старой версии: перезапустите его (npm run dev или npm run demo).' };
  const err = (data as { error?: { message?: unknown } } | null)?.error;
  return { ok: false, message: typeof err?.message === 'string' ? err.message : `Сервер ответил ошибкой ${res.status}.` };
}
