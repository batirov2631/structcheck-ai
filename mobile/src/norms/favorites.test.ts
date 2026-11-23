import { describe, expect, it } from 'vitest';
import { filterAndGroup, LEGACY_CATALOG as CATALOG } from './catalog';
import { onlyFavorites, parseFavorites, serializeFavorites, toggleFavorite } from './favorites';

const known = CATALOG.documents.map((d) => d.id);

describe('избранные документы', () => {
  it('звёздочка ставится и снимается', () => {
    expect(toggleFavorite([], 'sp-en-1993-1-1')).toEqual(['sp-en-1993-1-1']);
    expect(toggleFavorite(['a', 'sp-en-1993-1-1'], 'sp-en-1993-1-1')).toEqual(['a']);
  });

  it('сохранённое читается обратно', () => {
    const list = ['sp-en-1993-1-1', 'gost-26020-83'];
    expect(parseFavorites(serializeFavorites(list), known)).toEqual(list);
  });

  it('мусор → пусто; документов, которых нет в каталоге, нет и в избранном; повторы убираются', () => {
    expect(parseFavorites(null, known)).toEqual([]);
    expect(parseFavorites('мусор', known)).toEqual([]);
    expect(parseFavorites('{"version":1,"ids":["nope","sp-en-1993-1-1","sp-en-1993-1-1",5]}', known)).toEqual([
      'sp-en-1993-1-1',
    ]);
  });

  it('фильтр «Избранные»: только отмеченные, пустые разделы убраны', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'norms', codes: null, query: '' });
    const fav = onlyFavorites(groups, ['sp-en-1993-1-1', 'sp-2.03-30-2017']);
    expect(fav.map((g) => g.id)).toEqual(['structures', 'seismic']);
    expect(fav.flatMap((g) => g.documents.map((d) => d.id))).toEqual(['sp-en-1993-1-1', 'sp-2.03-30-2017']);
    expect(onlyFavorites(groups, [])).toEqual([]);
  });
});
