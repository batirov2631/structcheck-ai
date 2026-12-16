import { describe, expect, it } from 'vitest';

import { activeOperator, BASIC_ROWS, CALC_MODE_KEY, HAPTIC_KEYS, FUNCTION_ROWS, loadCalcMode, parseCalcMode, saveCalcMode } from './calc-layout';
import { EMPTY_INPUT, pressKey, type CalcKey } from './calc-input';
import { AI_WRONG_STEPS, compareWithCalculator, parseSolution, solutionQuestion } from './ai-solution';
import { calculate } from './expression';

const labels = (rows: readonly (readonly { label: string }[])[]) => rows.map((r) => r.map((x) => x.label));

describe('раскладки калькулятора', () => {
  it('«Обычный» — 4 × 5, «⌫» первой слева, потом AC', () => {
    expect(labels(BASIC_ROWS)).toEqual([
      ['⌫', 'AC', '%', '÷'],
      ['7', '8', '9', '×'],
      ['4', '5', '6', '−'],
      ['1', '2', '3', '+'],
      ['±', '0', ',', '='],
    ]);
  });

  it('«Инженерный» — 14 функций над цифрами, без повторов', () => {
    const fn = FUNCTION_ROWS.flat().map((x) => x.label);
    expect(fn).toHaveLength(14);
    for (const want of ['Град', 'sin', 'cos', 'tan', 'ln', 'log', 'x²', 'xʸ', '√', 'ⁿ√', '(', ')', 'π', 'e']) expect(fn).toContain(want);
    const all = [...BASIC_ROWS.flat(), ...FUNCTION_ROWS.flat()].map((x) => x.key);
    expect(new Set(all).size).toBe(all.length);
  });

  it('каждая кнопка что-то делает: нажатие меняет строку', () => {
    for (const key of [...BASIC_ROWS.flat(), ...FUNCTION_ROWS.flat()].map((x) => x.key)) {
      if (key === '=' || key === 'mode' || key === 'C' || key === '⌫' || key === ')' || key === '%' || key === '²') continue;
      expect(pressKey({ expr: '2', justEvaluated: false }, key as CalcKey).expr).not.toBe('2');
    }
  });

  it('вибрация только на «⌫» и «AC»', () => {
    const withHaptic = [...BASIC_ROWS.flat(), ...FUNCTION_ROWS.flat()].filter((x) => HAPTIC_KEYS.has(x.key)).map((x) => x.label);
    expect(withHaptic).toEqual(['⌫', 'AC']);
  });

  it('режим запоминается; по умолчанию — «Обычный»', () => {
    expect(parseCalcMode('scientific')).toBe('scientific');
    expect(parseCalcMode('basic')).toBe('basic');
    expect(parseCalcMode(null)).toBe('basic');
    expect(parseCalcMode('что-то')).toBe('basic');
  });

  it('выбор режима сохраняется и читается при следующем открытии', async () => {
    const mem = new Map<string, string>();
    const store = { getItem: async (k: string) => mem.get(k) ?? null, setItem: async (k: string, v: string) => void mem.set(k, v) };
    expect(await loadCalcMode(store)).toBe('basic');
    await saveCalcMode(store, 'scientific');
    expect(mem.get(CALC_MODE_KEY)).toBe('scientific');
    expect(await loadCalcMode(store)).toBe('scientific');
    await saveCalcMode(store, 'basic');
    expect(await loadCalcMode(store)).toBe('basic');
    const broken = { getItem: async () => { throw new Error('нет памяти'); }, setItem: async () => { throw new Error('нет памяти'); } };
    expect(await loadCalcMode(broken)).toBe('basic');
    await expect(saveCalcMode(broken, 'scientific')).resolves.toBeUndefined();
  });

  it('выбранная операция подсвечена, пока не введено следующее число', () => {
    const typed = (keys: CalcKey[]) => keys.reduce(pressKey, EMPTY_INPUT);
    expect(activeOperator(typed(['5', '×']).expr, false)).toBe('×');
    expect(activeOperator(typed(['5', '×', '3']).expr, false)).toBeNull();
    expect(activeOperator(typed(['5', '×', '−']).expr, false)).toBe('×');
    expect(activeOperator('8−', false)).toBe('−');
    expect(activeOperator('8+', true)).toBeNull();
  });
});

describe('решение ИИ: шаги и сверка с калькулятором', () => {
  const AI = [
    'Привет! Давай разберём.',
    '1. Сначала скобки: 3,5 + 1 = 4,5',
    '2. Квадрат: 4,5² = 20,25',
    '**Шаг 3:** Умножаем: 2 × 20,25 = 40,5',
    '- Корень: √16 = 4',
    '5) Вычитаем: 40,5 − 4 = 36,5',
    'Ответ: 36,5',
    '',
    'Это общий ответ ИИ, не нормативный документ.',
  ].join('\n');

  it('каждый шаг — отдельной строкой, без номеров, приветствия и подписи', () => {
    const s = parseSolution(AI);
    expect(s.steps).toEqual([
      'Сначала скобки: 3,5 + 1 = 4,5',
      'Квадрат: 4,5² = 20,25',
      'Умножаем: 2 × 20,25 = 40,5',
      'Корень: √16 = 4',
      'Вычитаем: 40,5 − 4 = 36,5',
    ]);
    expect(s.final).toBe('36,5');
    expect(s.finalNumber).toBe(36.5);
  });

  it('итог совпадает с калькулятором', () => {
    const calc = calculate('2×(3,5+1)²−√16');
    expect(calc.ok && compareWithCalculator(parseSolution(AI), calc.value)).toBe('match');
  });

  it('ИИ ошибся — «mismatch» (на экране: «ИИ ошибся в шагах…»)', () => {
    const wrong = AI.replace('Ответ: 36,5', 'Ответ: 38,5');
    expect(compareWithCalculator(parseSolution(wrong), 36.5)).toBe('mismatch');
    expect(AI_WRONG_STEPS).toBe('ИИ ошибся в шагах, верный ответ — от калькулятора');
  });

  it('округление ИИ учитывается: 0,33 ≈ 1/3, но 36 ≠ 36,5', () => {
    expect(compareWithCalculator(parseSolution('Ответ: 0,33'), 1 / 3)).toBe('match');
    expect(compareWithCalculator(parseSolution('Ответ: ≈ 0,333'), 1 / 3)).toBe('match');
    expect(compareWithCalculator(parseSolution('Ответ: 36'), 36.5)).toBe('mismatch');
    expect(compareWithCalculator(parseSolution('Ответ: −2'), -2)).toBe('match');
    expect(compareWithCalculator(parseSolution('Ответ: 1 234,5'), 1234.5)).toBe('match');
  });

  it('нет итога — «unknown»; уравнение — число из «x = 4»', () => {
    expect(compareWithCalculator(parseSolution('Шаги без итога'), 5)).toBe('unknown');
    const eq = parseSolution('2x = 8\nx = 4\n**Ответ:** x = 4');
    expect(eq.final).toBe('x = 4');
    expect(eq.finalNumber).toBe(4);
  });

  it('вопрос ИИ: шаги отдельными строками, итог последней строкой', () => {
    const q = solutionQuestion('2x+3=11', 'equation');
    expect(q).toContain('уравнение');
    expect(q).toContain('2x+3=11');
    expect(q).toMatch(/Ответ: …/);
  });
});
