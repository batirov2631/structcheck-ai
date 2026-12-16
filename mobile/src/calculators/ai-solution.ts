/**
 * Пошаговое решение ИИ для «Решить по фото» (2026-12-16): вопрос в режиме «Любой вопрос»,
 * разбор ответа на шаги и итог, сверка итога ИИ с калькулятором.
 * Верный ответ для выражения — всегда от калькулятора (код); ИИ только объясняет шаги.
 * Чистые функции — их проверяют тесты.
 */

import type { MathKind } from './math-photo-client';

export const AI_WRONG_STEPS = 'ИИ ошибся в шагах, верный ответ — от калькулятора';
export const AI_NO_FINAL = 'ИИ не назвал итог — верный ответ от калькулятора';
export const AI_MATCHES = 'Итог ИИ совпадает с калькулятором';

/** Вопрос ИИ: шаги отдельными строками, без вступления, последняя строка — «Ответ: …». */
export function solutionQuestion(text: string, kind: MathKind): string {
  const what = kind === 'expression' ? 'пример' : kind === 'equation' ? 'уравнение' : 'задачу';
  return [
    `Реши ${what} по шагам: ${text}`,
    'Каждый шаг — отдельной строкой, коротко, без вступления и приветствия.',
    'Последняя строка — «Ответ: …» (только итог).',
  ].join('\n');
}

export interface ParsedSolution {
  steps: string[];
  /** Текст итога после «Ответ:», например «36,5» или «x = 4». */
  final: string | null;
  /** Последнее число в итоге: 36,5 → 36.5; «x = 4» → 4. */
  finalNumber: number | null;
  /** Сколько знаков после запятой у итога ИИ (для сверки с округлением). */
  finalDecimals: number;
}

/** Строки, которые не шаги: подпись сервера «общий ответ ИИ», приветствия. */
const NOT_A_STEP = [/общий ответ ии/i, /^(привет|здравствуй|давай(те)? (разбер|реш))/i];

function cleanLine(line: string): string {
  return line
    .replace(/\*\*/g, '')
    .replace(/^#+\s*/, '')
    .replace(/^\s*(?:шаг\s*\d+\s*[:.)]|\d+\s*[.)]|[-–•*])\s*/i, '')
    .trim();
}

const NUMBER = /[−-]?\d+(?:[.,]\d+)?/g;

export function parseSolution(answer: string): ParsedSolution {
  const lines = answer
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '');
  let final: string | null = null;
  let finalIndex = -1;
  lines.forEach((l, i) => {
    const m = /^(?:\*\*)?\s*(?:итог|ответ)\s*(?:\*\*)?\s*[:：—-]\s*(.+)$/i.exec(l);
    if (m) {
      final = m[1].replace(/\*\*/g, '').trim();
      finalIndex = i;
    }
  });
  const steps = lines
    .filter((_, i) => i !== finalIndex)
    .map(cleanLine)
    .filter((l) => l !== '' && !NOT_A_STEP.some((re) => re.test(l)));

  let finalNumber: number | null = null;
  let finalDecimals = 0;
  if (final !== null) {
    const nums = (final as string).replace(/\s(?=\d{3}\b)/g, '').match(NUMBER);
    const last = nums?.[nums.length - 1];
    if (last) {
      finalNumber = Number(last.replace('−', '-').replace(',', '.'));
      finalDecimals = /[.,](\d+)$/.exec(last)?.[1].length ?? 0;
    }
  }
  return { steps, final, finalNumber, finalDecimals };
}

export type AnswerCheck = 'match' | 'mismatch' | 'unknown';

/**
 * Сверка итога ИИ с калькулятором с учётом округления ИИ: «0,33» совпадает с 1/3,
 * «36» с 36,5 — нет. Нет числа в итоге — «unknown».
 */
export function compareWithCalculator(s: ParsedSolution, calcValue: number): AnswerCheck {
  if (s.finalNumber === null || !Number.isFinite(s.finalNumber)) return 'unknown';
  // Округляем ответ калькулятора до стольких же знаков, сколько у ИИ, и сравниваем.
  const rounded = Number(calcValue.toFixed(Math.min(s.finalDecimals, 20)));
  const eps = 1e-9 * Math.max(1, Math.abs(calcValue));
  return Math.abs(s.finalNumber - rounded) <= eps || Math.abs(s.finalNumber - calcValue) <= eps ? 'match' : 'mismatch';
}
