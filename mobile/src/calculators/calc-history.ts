/**
 * История калькулятора: последние 20 вычислений, на телефоне (AsyncStorage, ключ structcheck.calcHistory).
 * Нажатие на запись возвращает выражение в строку. «Сбросить все данные» в Профиле стирает и её
 * (стирает все ключи structcheck.*). Чистые функции — их проверяют тесты.
 */

export const CALC_HISTORY_KEY = 'structcheck.calcHistory';
export const CALC_HISTORY_MAX = 20;

export interface CalcHistoryEntry {
  expression: string;
  /** Результат, как его показали на экране. */
  result: string;
  /** Решено по фото («Решить по фото»). */
  photo?: true;
}

/** Новая запись — сверху; такая же, как последняя, не повторяется; не больше 20. */
export function addToHistory(list: readonly CalcHistoryEntry[], entry: CalcHistoryEntry): CalcHistoryEntry[] {
  const first = list[0];
  if (first && first.expression === entry.expression && first.result === entry.result) return [...list];
  return [entry, ...list].slice(0, CALC_HISTORY_MAX);
}

export function serializeHistory(list: readonly CalcHistoryEntry[]): string {
  return JSON.stringify({ version: 1, items: list });
}

/** Из памяти: битые и лишние записи отбрасываются. */
export function parseHistory(raw: string | null): CalcHistoryEntry[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as { items?: unknown };
    if (!Array.isArray(data.items)) return [];
    return data.items
      .filter(
        (x): x is CalcHistoryEntry =>
          typeof x === 'object' && x !== null && typeof (x as CalcHistoryEntry).expression === 'string' && typeof (x as CalcHistoryEntry).result === 'string',
      )
      .map((x): CalcHistoryEntry => ({
        expression: x.expression.slice(0, 300),
        result: x.result.slice(0, 60),
        ...(x.photo === true ? { photo: true as const } : {}),
      }))
      .slice(0, CALC_HISTORY_MAX);
  } catch {
    return [];
  }
}
