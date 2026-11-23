/**
 * «Распознать текст»: фото страницы → текст, как он написан на странице.
 * Gemini только переписывает видимый текст, ничего не добавляет и не исправляет.
 * Фото нигде не сохраняется и не кэшируется. Чистые функции — их проверяют тесты.
 */

import { MAX_IMAGE_BASE64 } from './extract.ts';

export interface OcrRequest {
  /** Фото в base64 (без префикса data:). */
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png';
}

/** Ответ модели, если на фото нет текста. */
export const NO_TEXT_MARK = 'НЕТ ТЕКСТА';

/** Больше этого текст не отдаём: одна страница A4 — обычно 2–5 тыс. знаков. */
export const MAX_OCR_TEXT = 20_000;

export type ParsedOcrRequest = { ok: true; value: OcrRequest } | { ok: false; message: string };

export function parseOcrRequest(body: unknown): ParsedOcrRequest {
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

export const OCR_SYSTEM_PROMPT =
  'Ты переписываешь текст с фото страницы. Ничего не добавляешь, не исправляешь, не переводишь и не пересказываешь.';

export const OCR_PROMPT = [
  'Перепиши весь текст с этого фото страницы.',
  'Правила:',
  '1. Сохраняй порядок, абзацы и переносы строк; язык — как на фото (русский, казахский, английский).',
  '2. Числа, единицы, номера пунктов и формулы переписывай точно как на фото. Формулу пиши в одну строку обычными символами.',
  '3. Неразборчивое слово замени на [неразборчиво]. Ничего не угадывай и не дописывай.',
  '4. Таблицу пиши построчно, ячейки разделяй « | ».',
  '5. Без пояснений, заголовков от себя и разметки Markdown — только текст со страницы.',
  `6. Если на фото нет текста, ответь ровно: ${NO_TEXT_MARK}`,
].join('\n');

export function buildOcrContents(req: OcrRequest) {
  return [
    {
      role: 'user',
      parts: [{ inlineData: { mimeType: req.mimeType, data: req.imageBase64 } }, { text: OCR_PROMPT }],
    },
  ];
}

export const OCR_GENERATION_CONFIG = { temperature: 0, maxOutputTokens: 8192 };

/** Ответ модели → текст или null («текста нет»). Снимаем обёртку ``` и лишние пустые строки. */
export function cleanOcrText(raw: string): string | null {
  const text = raw
    .replace(/\r\n/g, '\n')
    .trim()
    .replace(/^```[a-z]*\n?/i, '')
    .replace(/\n?```$/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text === '' || text.replace(/[.\s]/g, '').toUpperCase() === NO_TEXT_MARK.replace(/\s/g, '')) return null;
  return text.slice(0, MAX_OCR_TEXT);
}
