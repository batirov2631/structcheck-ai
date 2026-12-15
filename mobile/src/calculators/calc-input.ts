/**
 * Ввод с кнопок калькулятора: что станет со строкой выражения после нажатия.
 * «=» считает экран (expression.ts); здесь — только правка строки. Чистые функции — их проверяют тесты.
 */

import { openParens } from './expression';

export type CalcKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | ',' | '+' | '−' | '×' | '÷' | '^' | 'ⁿ√' | '(' | ')' | '%' | '²' | '√' | 'π' | 'e'
  | 'sin' | 'cos' | 'tan' | 'log' | 'ln'
  | '±' | '⌫' | 'C';

export interface InputState {
  expr: string;
  /** Только что нажали «=»: цифра начинает новое выражение, знак — продолжает от результата. */
  justEvaluated: boolean;
}

export const EMPTY_INPUT: InputState = { expr: '', justEvaluated: false };

const BINARY = ['+', '−', '×', '÷', '^', 'ⁿ√'];
const FUNCS = ['sin', 'cos', 'tan', 'log', 'ln'];
const MAX_LEN = 120;

function endsWithBinary(s: string): string | null {
  return BINARY.find((op) => s.endsWith(op)) ?? null;
}

/** Строка после нажатия кнопки. */
export function pressKey(state: InputState, key: CalcKey): InputState {
  const starts = /^[0-9,(π√e]$|^(sin|cos|tan|log|ln)$/.test(key);
  let s = state.justEvaluated && starts ? '' : state.expr;
  const next = (expr: string): InputState => ({ expr: expr.length > MAX_LEN ? s : expr, justEvaluated: false });

  switch (key) {
    case 'C':
      return EMPTY_INPUT;
    case '⌫': {
      if (state.justEvaluated) return EMPTY_INPUT;
      const fn = FUNCS.find((f) => s.endsWith(f + '('));
      if (fn) return next(s.slice(0, -(fn.length + 1)));
      if (s.endsWith('ⁿ√')) return next(s.slice(0, -2));
      return next(s.slice(0, -1));
    }
    case '±':
      return next(toggleSign(s));
    case ',': {
      const num = /[0-9,]*$/.exec(s)?.[0] ?? '';
      if (num.includes(',')) return { ...state, justEvaluated: false };
      return next(num === '' ? s + '0,' : s + ',');
    }
    case '+':
    case '×':
    case '÷':
    case '^':
    case 'ⁿ√': {
      if (s === '') return next('0' + key);
      if (s.endsWith('(')) return { ...state, justEvaluated: false };
      const last = endsWithBinary(s);
      if (last) {
        // «5×−» + «+» → «5+»: убираем и минус после знака.
        const base = s.slice(0, -last.length);
        const prev = endsWithBinary(base);
        return next((prev && last === '−' ? base.slice(0, -prev.length) : base) + key);
      }
      return next(s + key);
    }
    case '−': {
      const last = endsWithBinary(s);
      if (last === '−' || last === '+') return next(s.slice(0, -1) + '−');
      return next(s + '−'); // после ×, ÷, ^, ( и в начале — отрицательное число
    }
    case ')': {
      if (openParens(s) === 0 || s.endsWith('(') || endsWithBinary(s)) return { ...state, justEvaluated: false };
      return next(s + ')');
    }
    case '%':
    case '²': {
      if (s === '' || s.endsWith('(') || endsWithBinary(s)) return { ...state, justEvaluated: false };
      return next(s + key);
    }
    case 'sin':
    case 'cos':
    case 'tan':
    case 'log':
    case 'ln':
      return next(s + key + '(');
    default:
      return next(s + key);
  }
}

/** ± меняет знак последнего числа: 12+5 → 12+(−5) → 12+5. */
export function toggleSign(s: string): string {
  const undo = /\(−([0-9,]+|π|e)$/.exec(s);
  if (undo) return s.slice(0, undo.index) + undo[1];
  if (s.endsWith('(−')) return s.slice(0, -2);
  const num = /([0-9,]+|π|e)$/.exec(s);
  if (num) return s.slice(0, num.index) + '(−' + num[1];
  return s + '(−';
}
