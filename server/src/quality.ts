/**
 * Проверка качества ИИ-чата (scripts/quality-check.ts): список вопросов → ответы → таблица CSV для ручной оценки.
 * Здесь — чистые функции, их проверяют тесты.
 */

import { isNotFound } from './rag.ts';

/** Вопросы из файла: по одному на строку; пустые строки и строки с «#» пропускаем. */
export function parseQuestions(text: string): string[] {
  return text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'));
}

export interface QualityRow {
  n: number;
  question: string;
  answer: string;
  /** Подписи источников: «СП РК EN 1993-1-1:2005/2011, п. 6.2.6». */
  sources: string[];
  /** Текст ошибки сервера (лимит, перегрузка) — тогда ответа нет. */
  error: string;
  model: string;
}

export const CSV_HEADER = ['№', 'Вопрос', 'Ответ', 'Источники', 'Не нашёл', 'Ошибка', 'Модель', 'Оценка', 'Комментарий'];

/** Подсказка в колонке «Оценка» не пишется — автор заполняет её сам: верно / частично / неверно / выдумал. */
export function rowCells(r: QualityRow): string[] {
  const notFound = r.error ? '' : isNotFound(r.answer) ? 'да' : 'нет';
  return [String(r.n), r.question, r.answer, r.sources.join('\n'), notFound, r.error, r.model, '', ''];
}

/** Ячейка CSV: в кавычках, если есть разделитель, кавычка или перенос строки; кавычки удваиваются. */
function cell(value: string, sep: string): string {
  return value.includes(sep) || /["\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Таблица CSV для Excel с русскими настройками: разделитель «;», в начале BOM (иначе Excel покажет
 * кракозябры вместо кириллицы), строки через CRLF.
 */
export function toCsv(rows: readonly QualityRow[], sep = ';'): string {
  const lines = [CSV_HEADER, ...rows.map(rowCells)].map((cells) => cells.map((c) => cell(c, sep)).join(sep));
  return `﻿${lines.join('\r\n')}\r\n`;
}
