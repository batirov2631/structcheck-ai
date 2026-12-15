/**
 * Калькулятор: разбор и вычисление выражения — свой небольшой разборщик (рекурсивный спуск).
 * НИКАКОГО eval и Function: строка разбирается на числа, знаки и имена функций из списка,
 * всё остальное — ошибка «Непонятный символ». Считает код, не ИИ.
 *
 * Порядок (от слабого к сильному):
 *   + −            (a + b% = a + a·b/100, a − b% = a − a·b/100 — как на iPhone)
 *   × ÷            (и умножение без знака: 2π, 3(4+1), 2√9)
 *   унарный −      (−2² = −4, как в математике)
 *   ^  ⁿ√          (справа налево: 2^3^2 = 2^9; 27ⁿ√3 — корень 3-й степени из 27)
 *   x²  %          (после числа)
 *   числа, π, e, ( … ), √x, sin( … ), cos, tan, log, ln
 *
 * Чистые функции — их проверяют тесты (expression.test.ts).
 */

export type AngleMode = 'deg' | 'rad';

export class CalcError extends Error {}

/** Ошибки — понятными словами. */
export const ERR = {
  divZero: 'Деление на ноль',
  negRoot: 'Корень из отрицательного числа',
  unclosed: 'Незакрытая скобка',
  extraClose: 'Лишняя закрывающая скобка',
  log: 'Логарифм определён только для положительных чисел',
  tan: 'tan не определён при этом угле',
  tooBig: 'Слишком большое число',
  negPow: 'Дробная степень отрицательного числа не определена',
  rootIndex: 'Степень корня не может быть нулём',
  empty: 'Введите выражение',
  incomplete: 'Выражение не закончено',
  undefined: 'Результат не определён',
} as const;

// ---- лексемы ----

type Op = '+' | '−' | '×' | '÷' | '^' | 'ⁿ√';
type Func = 'sin' | 'cos' | 'tan' | 'log' | 'ln';
type Token =
  | { t: 'num'; v: number }
  | { t: 'const'; v: 'π' | 'e' }
  | { t: 'op'; v: Op }
  | { t: 'func'; v: Func }
  | { t: 'sqrt' }
  | { t: 'sq' }
  | { t: 'pct' }
  | { t: '(' }
  | { t: ')' };

const FUNCS: readonly Func[] = ['sin', 'cos', 'tan', 'log', 'ln'];
const MAX_INPUT = 300;

export function tokenize(input: string): Token[] {
  if (input.length > MAX_INPUT) throw new CalcError('Слишком длинное выражение');
  const out: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === ' ' || ch === ' ' || ch === ' ') {
      i++;
      continue;
    }
    // Число: цифры с одной запятой или точкой.
    if (/[0-9]/.test(ch) || ((ch === ',' || ch === '.') && /[0-9]/.test(input[i + 1] ?? ''))) {
      let j = i;
      let sep = false;
      while (j < input.length && (/[0-9]/.test(input[j]) || input[j] === ',' || input[j] === '.')) {
        if (input[j] === ',' || input[j] === '.') {
          if (sep) throw new CalcError('Лишняя запятая в числе');
          sep = true;
        }
        j++;
      }
      const text = input.slice(i, j).replace(',', '.');
      if (text.replace('.', '').length > 15) throw new CalcError('Слишком длинное число');
      out.push({ t: 'num', v: Number(text.endsWith('.') ? text.slice(0, -1) : text) });
      i = j;
      continue;
    }
    if (input.startsWith('ⁿ√', i)) {
      out.push({ t: 'op', v: 'ⁿ√' });
      i += 2;
      continue;
    }
    const single: Record<string, Token> = {
      '+': { t: 'op', v: '+' },
      '-': { t: 'op', v: '−' },
      '−': { t: 'op', v: '−' },
      '–': { t: 'op', v: '−' },
      '*': { t: 'op', v: '×' },
      '×': { t: 'op', v: '×' },
      '·': { t: 'op', v: '×' },
      '/': { t: 'op', v: '÷' },
      '÷': { t: 'op', v: '÷' },
      ':': { t: 'op', v: '÷' },
      '^': { t: 'op', v: '^' },
      '(': { t: '(' },
      ')': { t: ')' },
      '√': { t: 'sqrt' },
      '²': { t: 'sq' },
      '%': { t: 'pct' },
      'π': { t: 'const', v: 'π' },
    };
    if (single[ch]) {
      out.push(single[ch]);
      i++;
      continue;
    }
    // Имена: только из списка (sin, cos, tan, log, ln, sqrt, pi, e).
    if (/[a-z]/i.test(ch)) {
      let j = i;
      while (j < input.length && /[a-z]/i.test(input[j])) j++;
      const word = input.slice(i, j).toLowerCase();
      if ((FUNCS as readonly string[]).includes(word)) out.push({ t: 'func', v: word as Func });
      else if (word === 'sqrt') out.push({ t: 'sqrt' });
      else if (word === 'pi') out.push({ t: 'const', v: 'π' });
      else if (word === 'e') out.push({ t: 'const', v: 'e' });
      else throw new CalcError(`Непонятный символ: ${input.slice(i, j)}`);
      i = j;
      continue;
    }
    throw new CalcError(`Непонятный символ: ${ch}`);
  }
  return out;
}

// ---- дерево выражения ----

type Node =
  | { k: 'num'; v: number }
  | { k: 'neg'; x: Node }
  | { k: 'bin'; op: '+' | '−' | '×' | '÷'; a: Node; b: Node }
  | { k: 'pow'; a: Node; b: Node }
  | { k: 'root'; x: Node; n: Node }
  | { k: 'sq'; x: Node }
  | { k: 'pct'; x: Node }
  | { k: 'sqrt'; x: Node }
  | { k: 'func'; f: Func; x: Node };

class Parser {
  private i = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): Node {
    if (this.tokens.length === 0) throw new CalcError(ERR.empty);
    const node = this.additive();
    const rest = this.peek();
    if (rest) throw new CalcError(rest.t === ')' ? ERR.extraClose : ERR.incomplete);
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }

  private next(): Token | undefined {
    return this.tokens[this.i++];
  }

  private isOp(v: Op): boolean {
    const p = this.peek();
    return p?.t === 'op' && p.v === v;
  }

  private additive(): Node {
    let a = this.multiplicative();
    while (this.isOp('+') || this.isOp('−')) {
      const op = (this.next() as { v: '+' | '−' }).v;
      const b = this.multiplicative();
      a = { k: 'bin', op, a, b };
    }
    return a;
  }

  /** Начинается ли со следующей лексемы новое число/скобка — для умножения без знака. */
  private startsOperand(): boolean {
    const p = this.peek();
    return p !== undefined && (p.t === 'num' || p.t === 'const' || p.t === '(' || p.t === 'func' || p.t === 'sqrt');
  }

  private multiplicative(): Node {
    let a = this.unary();
    for (;;) {
      if (this.isOp('×') || this.isOp('÷')) {
        const op = (this.next() as { v: '×' | '÷' }).v;
        a = { k: 'bin', op, a, b: this.unary() };
      } else if (this.startsOperand()) {
        a = { k: 'bin', op: '×', a, b: this.unary() };
      } else return a;
    }
  }

  private unary(): Node {
    if (this.isOp('−')) {
      this.next();
      return { k: 'neg', x: this.unary() };
    }
    if (this.isOp('+')) {
      this.next();
      return this.unary();
    }
    return this.power();
  }

  private power(): Node {
    const base = this.postfix();
    if (this.isOp('^')) {
      this.next();
      return { k: 'pow', a: base, b: this.unary() };
    }
    if (this.isOp('ⁿ√')) {
      this.next();
      return { k: 'root', x: base, n: this.unary() };
    }
    return base;
  }

  private postfix(): Node {
    let x = this.primary();
    for (;;) {
      const p = this.peek();
      if (p?.t === 'sq') {
        this.next();
        x = { k: 'sq', x };
      } else if (p?.t === 'pct') {
        this.next();
        x = { k: 'pct', x };
      } else return x;
    }
  }

  private primary(): Node {
    const tok = this.next();
    if (!tok) throw new CalcError(ERR.incomplete);
    switch (tok.t) {
      case 'num':
        return { k: 'num', v: tok.v };
      case 'const':
        return { k: 'num', v: tok.v === 'π' ? Math.PI : Math.E };
      case '(': {
        if (this.peek()?.t === ')') throw new CalcError(ERR.incomplete);
        const inner = this.additive();
        const close = this.next();
        if (!close) throw new CalcError(ERR.unclosed);
        if (close.t !== ')') throw new CalcError(ERR.incomplete);
        return inner;
      }
      case 'sqrt':
        // √ относится к ближайшему числу или скобке: √9 + 1 = 4; −√4: см. unary.
        return { k: 'sqrt', x: this.postfixOperandForRoot() };
      case 'func': {
        if (this.peek()?.t !== '(') throw new CalcError(`После ${tok.v} нужна скобка: ${tok.v}(…)`);
        return { k: 'func', f: tok.v, x: this.primary() };
      }
      case ')':
        throw new CalcError(ERR.extraClose);
      default:
        throw new CalcError(ERR.incomplete);
    }
  }

  /** Аргумент √: число, константа, скобка, функция или ещё один √ (знак минус — тоже: √−4 → ошибка). */
  private postfixOperandForRoot(): Node {
    if (this.isOp('−')) {
      this.next();
      return { k: 'neg', x: this.postfixOperandForRoot() };
    }
    return this.primary();
  }
}

// ---- вычисление ----

/** Убрать «хвосты» двоичной арифметики: 0,49999999999999994 → 0,5; 1e-17 → 0. */
export function tidy(v: number): number {
  if (!Number.isFinite(v)) return v;
  if (Math.abs(v) < 1e-13) return 0;
  return Number(v.toPrecision(12));
}

function check(v: number): number {
  if (Number.isNaN(v)) throw new CalcError(ERR.undefined);
  if (!Number.isFinite(v)) throw new CalcError(ERR.tooBig);
  return v;
}

function evaluate(node: Node, mode: AngleMode): number {
  const ev = (n: Node) => evaluate(n, mode);
  switch (node.k) {
    case 'num':
      return node.v;
    case 'neg':
      return -ev(node.x);
    case 'bin': {
      const a = ev(node.a);
      // Проценты как на iPhone: 200 + 10% = 220, 200 − 10% = 180; при × и ÷ — просто сотые доли.
      if ((node.op === '+' || node.op === '−') && node.b.k === 'pct') {
        const part = (a * ev(node.b.x)) / 100;
        return check(node.op === '+' ? a + part : a - part);
      }
      const b = ev(node.b);
      if (node.op === '+') return check(a + b);
      if (node.op === '−') return check(a - b);
      if (node.op === '×') return check(a * b);
      if (b === 0) throw new CalcError(ERR.divZero);
      return check(a / b);
    }
    case 'pow': {
      const a = ev(node.a);
      const b = ev(node.b);
      if (a === 0 && b < 0) throw new CalcError(ERR.divZero);
      if (a < 0 && !Number.isInteger(b)) throw new CalcError(ERR.negPow);
      return check(a ** b);
    }
    case 'root': {
      const x = ev(node.x);
      const n = ev(node.n);
      if (n === 0) throw new CalcError(ERR.rootIndex);
      if (x < 0) {
        // Корень нечётной целой степени из отрицательного: ∛−8 = −2.
        if (Number.isInteger(n) && Math.abs(n) % 2 === 1) return check(-(Math.abs(x) ** (1 / n)));
        throw new CalcError(ERR.negRoot);
      }
      if (x === 0 && n < 0) throw new CalcError(ERR.divZero);
      return check(x ** (1 / n));
    }
    case 'sq':
      return check(ev(node.x) ** 2);
    case 'pct':
      return ev(node.x) / 100;
    case 'sqrt': {
      const x = ev(node.x);
      if (x < 0) throw new CalcError(ERR.negRoot);
      return Math.sqrt(x);
    }
    case 'func': {
      const x = ev(node.x);
      switch (node.f) {
        case 'log':
          if (x <= 0) throw new CalcError(ERR.log);
          return Math.log10(x);
        case 'ln':
          if (x <= 0) throw new CalcError(ERR.log);
          return Math.log(x);
        default:
          return trig(node.f, x, mode);
      }
    }
  }
}

function trig(f: 'sin' | 'cos' | 'tan', x: number, mode: AngleMode): number {
  if (mode === 'deg') {
    // Точные значения для «круглых» углов: sin 180° = 0, а не 1,2·10⁻¹⁶; tan 90° — ошибка.
    const d = ((x % 360) + 360) % 360;
    if (f === 'tan' && (d === 90 || d === 270)) throw new CalcError(ERR.tan);
    if (f === 'sin' && (d === 0 || d === 180)) return 0;
    if (f === 'cos' && (d === 90 || d === 270)) return 0;
    if (f === 'tan' && (d === 0 || d === 180)) return 0;
  }
  const r = mode === 'deg' ? (x * Math.PI) / 180 : x;
  if (f === 'sin') return Math.sin(r);
  if (f === 'cos') return Math.cos(r);
  if (Math.abs(Math.cos(r)) < 1e-12) throw new CalcError(ERR.tan);
  return Math.tan(r);
}

export type CalcResult = { ok: true; value: number } | { ok: false; error: string };

/** Посчитать выражение. Ошибка — понятными словами. */
export function calculate(input: string, mode: AngleMode = 'deg'): CalcResult {
  try {
    const value = tidy(check(evaluate(new Parser(tokenize(input)).parse(), mode)));
    return { ok: true, value };
  } catch (e) {
    if (e instanceof CalcError) return { ok: false, error: e.message };
    return { ok: false, error: ERR.undefined };
  }
}

/** Сколько скобок не закрыто (для подсказки и предпросмотра). */
export function openParens(input: string): number {
  let n = 0;
  for (const ch of input) {
    if (ch === '(') n++;
    else if (ch === ')') n = Math.max(0, n - 1);
  }
  return n;
}

/**
 * Предпросмотр по мере ввода: недописанные скобки закрываем сами, незаконченное выражение («5+») —
 * не ошибка, а null (на экране остаётся прошлый результат серым).
 */
export function preview(input: string, mode: AngleMode = 'deg'): number | null {
  if (input.trim() === '') return null;
  const r = calculate(input + ')'.repeat(openParens(input)), mode);
  return r.ok ? r.value : null;
}

// ---- вывод числа ----

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

/** Число для экрана: до 10 значащих цифр, запятая, пробелы между тысячами; очень большие и малые — 1,2·10¹⁵. */
export function formatNumber(v: number): string {
  if (v === 0) return '0';
  const abs = Math.abs(v);
  if (abs >= 1e10 || abs < 1e-6) {
    const [m, exp] = v.toExponential(9).split('e');
    const mant = m.replace(/\.?0+$/, '').replace('.', ',').replace('-', '−');
    const e = String(Number(exp)).split('').map((c) => SUP[c] ?? c).join('');
    return `${mant}·10${e}`;
  }
  const fixed = Number(v.toPrecision(10)).toString();
  const [int, frac] = fixed.replace('-', '').split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${v < 0 ? '−' : ''}${grouped}${frac ? ',' + frac : ''}`;
}

/** Число для строки выражения (без пробелов между тысячами, чтобы его можно было дописывать). */
export function numberForInput(v: number): string {
  const s = formatNumber(v);
  if (s.includes('·10')) return Number(v.toPrecision(10)).toString().replace('.', ',').replace('-', '−').replace(/e\+?/, '×10^');
  return s.replace(/ /g, '');
}

/** Выражение с фото (*, /, -, sqrt, pi) → вид калькулятора (×, ÷, −, √, π), запятая вместо точки. */
export function toDisplayExpression(expr: string): string {
  return expr
    .replace(/\s+/g, '')
    .replace(/sqrt/gi, '√')
    .replace(/\bpi\b/gi, 'π')
    .replace(/\*\*/g, '^')
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/-/g, '−')
    .replace(/(\d)\.(\d)/g, '$1,$2')
    .replace(/\^2(?![0-9,])/g, '²');
}
