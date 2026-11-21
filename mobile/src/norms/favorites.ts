/**
 * Избранные документы норм: список id, хранится на телефоне.
 * Чистые функции — их проверяют тесты.
 */

import type { DocGroup } from './catalog';

export function toggleFavorite(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export function serializeFavorites(list: readonly string[]): string {
  return JSON.stringify({ version: 1, ids: list });
}

/** Повреждённые данные → пустой список; неизвестные документы отбрасываются. */
export function parseFavorites(raw: string | null, knownIds: readonly string[]): string[] {
  if (raw === null) return [];
  try {
    const data = JSON.parse(raw) as { version?: unknown; ids?: unknown };
    if (data?.version !== 1 || !Array.isArray(data.ids)) return [];
    return [...new Set(data.ids.filter((x): x is string => typeof x === 'string' && knownIds.includes(x)))];
  } catch {
    return [];
  }
}

/** Оставить в группах только избранные документы; пустые группы убрать. */
export function onlyFavorites(groups: readonly DocGroup[], favorites: readonly string[]): DocGroup[] {
  return groups
    .map((g) => ({ ...g, documents: g.documents.filter((d) => favorites.includes(d.id)) }))
    .filter((g) => g.documents.length > 0);
}
