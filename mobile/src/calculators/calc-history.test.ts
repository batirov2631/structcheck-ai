import { describe, expect, it } from 'vitest';

import { addToHistory, CALC_HISTORY_MAX, parseHistory, serializeHistory } from './calc-history';

describe('история калькулятора', () => {
  it('новая запись сверху, повтор подряд не добавляется', () => {
    let list = addToHistory([], { expression: '2+2', result: '4' });
    list = addToHistory(list, { expression: '3×3', result: '9' });
    list = addToHistory(list, { expression: '3×3', result: '9' });
    expect(list.map((x) => x.expression)).toEqual(['3×3', '2+2']);
  });

  it('не больше 20 записей', () => {
    let list = addToHistory([], { expression: '0', result: '0' });
    for (let i = 1; i < 30; i++) list = addToHistory(list, { expression: String(i), result: String(i) });
    expect(list).toHaveLength(CALC_HISTORY_MAX);
    expect(list[0].expression).toBe('29');
  });

  it('пометка «по фото» сохраняется', () => {
    const list = [{ expression: '2×(3,5+1)²−√16', result: '36,5', photo: true as const }, { expression: '1+1', result: '2' }];
    expect(parseHistory(serializeHistory(list))).toEqual(list);
  });

  it('сохраняется и восстанавливается; битые данные — пустая история', () => {
    const list = [{ expression: '√16', result: '4' }];
    expect(parseHistory(serializeHistory(list))).toEqual(list);
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory('не json')).toEqual([]);
    expect(parseHistory(JSON.stringify({ items: [{ expression: 1 }, { expression: '1+1', result: '2' }] }))).toEqual([
      { expression: '1+1', result: '2' },
    ]);
  });
});
