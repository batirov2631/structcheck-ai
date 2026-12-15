/**
 * Проверка тела запроса /api/chat.
 */

import type { ChatMode } from './general.ts';
import type { ChatTurn, Role } from './prompt.ts';

export const MAX_QUESTION = 1000;
export const MAX_GROUP = 100;
export const MAX_HISTORY = 6;
export const MAX_HISTORY_TEXT = 2000;
/** Прикреплённый расчёт («Задать вопрос по этому расчёту»). */
export const MAX_CALC_CONTEXT = 3000;

export interface ChatRequest {
  question: string;
  role: Role;
  group: string;
  history: ChatTurn[];
  /** Сводка расчёта: итог, проверки, ход расчёта с пунктами. Нет — обычный вопрос. */
  calcContext?: string;
  /** «По нормам» (по умолчанию, правило 3) или «Любой вопрос» (общий ответ, general.ts). */
  mode: ChatMode;
}

export type Parsed = { ok: true; value: ChatRequest } | { ok: false; message: string };

export function parseChatRequest(body: unknown): Parsed {
  if (typeof body !== 'object' || body === null) return { ok: false, message: 'Пустой запрос' };
  const b = body as Record<string, unknown>;

  const question = typeof b.question === 'string' ? b.question.trim() : '';
  if (question === '') return { ok: false, message: 'Напишите вопрос' };
  if (question.length > MAX_QUESTION) {
    return { ok: false, message: `Вопрос слишком длинный: до ${MAX_QUESTION} символов` };
  }

  if (b.role !== 'student' && b.role !== 'specialist') return { ok: false, message: 'Неизвестная роль' };

  const group = typeof b.group === 'string' ? b.group.trim().slice(0, MAX_GROUP) : '';

  const rawHistory = Array.isArray(b.history) ? b.history : [];
  const history: ChatTurn[] = rawHistory
    .filter(
      (t): t is ChatTurn =>
        typeof t === 'object' &&
        t !== null &&
        ((t as ChatTurn).role === 'user' || (t as ChatTurn).role === 'assistant') &&
        typeof (t as ChatTurn).text === 'string' &&
        (t as ChatTurn).text.trim() !== '',
    )
    .slice(-MAX_HISTORY)
    .map((t) => ({ role: t.role, text: t.text.slice(0, MAX_HISTORY_TEXT) }));

  // Нет поля — «По нормам», как у старых версий приложения.
  const mode = b.mode === undefined || b.mode === null ? 'norms' : b.mode;
  if (mode !== 'norms' && mode !== 'general') return { ok: false, message: 'Неизвестный режим чата' };

  let calcContext: string | undefined;
  if (b.calcContext !== undefined && b.calcContext !== null) {
    if (typeof b.calcContext !== 'string') return { ok: false, message: 'Неправильные данные расчёта' };
    if (b.calcContext.length > MAX_CALC_CONTEXT) return { ok: false, message: 'Слишком длинные данные расчёта' };
    const t = b.calcContext.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
    // Прикреплённый расчёт — только «По нормам»; в «Любом вопросе» не используется.
    if (t !== '' && mode === 'norms') calcContext = t;
  }

  return { ok: true, value: { question, role: b.role, group, history, mode, ...(calcContext ? { calcContext } : {}) } };
}
