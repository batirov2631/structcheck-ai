/**
 * «С фото» в калькуляторе (2026-12-16): фото выражения или задачи → текст выражения.
 * Gemini только ПЕРЕПИСЫВАЕТ, что написано, и не решает: считает калькулятор в приложении (код).
 * Ответ строго JSON: {"expression": "...", "type": "expression" | "equation" | "other", "readable": true/false}.
 * Не читается — readable: false и пустое выражение, ничего не придумывать.
 * Фото нигде не сохраняется, не кэшируется и не пишется в лог. Чистые функции — их проверяют тесты.
 */

import { MAX_IMAGE_BASE64 } from './extract.ts';

/** Выражение с фото — до 200 знаков. */
export const MAX_MATH_EXPRESSION = 200;

export type MathKind = 'expression' | 'equation' | 'other';

export interface MathPhotoResult {
  expression: string;
  type: MathKind;
  readable: boolean;
}

export type MathPhotoRequest = { imageBase64: string; mimeType: 'image/jpeg' | 'image/png' };

export function parseMathPhotoRequest(body: unknown): { ok: true; value: MathPhotoRequest } | { ok: false; message: string } {
  if (typeof body !== 'object' || body === null) return { ok: false, message: 'Пустой запрос' };
  const b = body as Record<string, unknown>;
  if (typeof b.imageBase64 !== 'string' || b.imageBase64.length < 100) return { ok: false, message: 'Нет фото' };
  if (b.imageBase64.length > MAX_IMAGE_BASE64) {
    return { ok: false, message: 'Фото слишком большое. Попробуйте ещё раз — приложение сожмёт его.' };
  }
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(b.imageBase64.slice(0, 2000))) return { ok: false, message: 'Фото в непонятном формате' };
  const mimeType = b.mimeType === 'image/png' ? 'image/png' : b.mimeType === 'image/jpeg' ? 'image/jpeg' : null;
  if (!mimeType) return { ok: false, message: 'Нужен JPEG или PNG' };
  return { ok: true, value: { imageBase64: b.imageBase64, mimeType } };
}

export const MATH_PHOTO_SYSTEM_PROMPT =
  'Ты переписываешь математическое выражение с изображения в текст. Ты НЕ решаешь и не упрощаешь. Возвращаешь только JSON.';

export const MATH_PHOTO_PROMPT = [
  'На изображении — математическое выражение, уравнение или задача (написано от руки или напечатано).',
  'Перепиши его в поле "expression" точно как написано, не вычисляя и не упрощая.',
  'Запись для калькулятора: числа с точкой (3.5), знаки + - * / ^, скобки ( ), корень sqrt(x), число пи — pi,',
  'sin(x), cos(x), tan(x), log(x) — десятичный, ln(x), проценты — %. Дробь a/b пиши как (a)/(b), степень — ^, корень n-й степени — (x)^(1/n).',
  '',
  'Поле "type":',
  '- "expression" — выражение, которое можно просто посчитать (только числа и знаки, без неизвестных и без «=»);',
  '- "equation" — уравнение или неравенство (есть неизвестная x, y… и знак =, <, >);',
  '- "other" — текстовая задача, система, интеграл, предел, график и всё остальное. В "expression" — коротко, что написано (до 200 знаков).',
  '',
  'Поле "readable": false — если текст не читается, размыт, обрезан или на фото нет математики. Тогда "expression": "".',
  'Ничего не придумывай и не дописывай: если часть не видно — "readable": false.',
].join('\n');

export const MATH_PHOTO_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    expression: { type: 'STRING' },
    type: { type: 'STRING', enum: ['expression', 'equation', 'other'] },
    readable: { type: 'BOOLEAN' },
  },
  required: ['expression', 'type', 'readable'],
} as const;

export const MATH_PHOTO_GENERATION_CONFIG = {
  responseMimeType: 'application/json',
  responseSchema: MATH_PHOTO_RESPONSE_SCHEMA,
  temperature: 0,
  maxOutputTokens: 512,
};

export function buildMathPhotoContents(req: MathPhotoRequest) {
  return [{ role: 'user', parts: [{ inlineData: { mimeType: req.mimeType, data: req.imageBase64 } }, { text: MATH_PHOTO_PROMPT }] }];
}

/**
 * Ответ Gemini → проверенный результат. Код решает, что показать: неизвестный тип, пустое
 * или слишком длинное выражение — «не читается». null — ответ не JSON (ошибка ИИ).
 */
export function parseMathPhotoResponse(text: string): MathPhotoResult | null {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data: unknown;
  try {
    data = JSON.parse(cleaned);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  const expression =
    typeof d.expression === 'string' ? d.expression.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  const type: MathKind = d.type === 'expression' || d.type === 'equation' || d.type === 'other' ? d.type : 'other';
  const readable = d.readable === true && expression !== '' && expression.length <= MAX_MATH_EXPRESSION;
  return readable ? { expression, type, readable: true } : { expression: '', type, readable: false };
}
