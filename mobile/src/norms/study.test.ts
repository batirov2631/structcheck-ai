import { describe, expect, it } from 'vitest';

import { CATALOG, isFileBroken } from './catalog';
import {
  basicNumbers,
  COLLECTIONS,
  findTerm,
  GLOSSARY,
  highlightTerms,
  levelOf,
  parseRecent,
  pushRecent,
  RECENT_MAX,
  resolveCollection,
  serializeRecent,
} from './study';

describe('подборки', () => {
  it('6 подборок, в каждой 3–7 документов, у каждого есть «зачем»', () => {
    expect(COLLECTIONS.collections).toHaveLength(6);
    for (const c of COLLECTIONS.collections) {
      expect(c.docs.length, c.title).toBeGreaterThanOrEqual(3);
      expect(c.docs.length, c.title).toBeLessThanOrEqual(7);
      for (const d of c.docs) expect(d.why.trim().length, d.number).toBeGreaterThan(5);
    }
    expect(new Set(COLLECTIONS.collections.map((c) => c.id)).size).toBe(6);
  });

  it('каждый номер из подборок и списка «базовых» есть в каталоге', () => {
    for (const c of COLLECTIONS.collections) expect(resolveCollection(CATALOG, c).missing, c.title).toEqual([]);
    const numbers = new Set(CATALOG.documents.map((d) => d.number));
    for (const n of COLLECTIONS.basic) expect(numbers.has(n), n).toBe(true);
  });

  it('битые файлы в подборках видны — EN 1992-1-1 помечен как недоступный', () => {
    const rc = resolveCollection(CATALOG, COLLECTIONS.collections.find((c) => c.id === 'rc-slab')!);
    const en1992 = rc.items.find((i) => i.doc.number.startsWith('СП РК EN 1992-1-1'))!;
    expect(isFileBroken(en1992.doc)).toBe(true);
  });
});

describe('уровень', () => {
  it('из подборки или списка basic — «Базовый», остальное — «Специальный»', () => {
    const basic = basicNumbers(COLLECTIONS);
    expect(levelOf({ number: 'СП РК EN 1993-1-1:2005/2011' }, basic)).toBe('basic');
    expect(levelOf({ number: 'МСН 4.03-01-2003' }, basic)).toBe('basic');
    expect(levelOf({ number: 'СП РК EN 1993-6:2007/2011' }, basic)).toBe('special');
  });
});

describe('словарь и подсветка', () => {
  it('18 терминов, id не повторяются, у каждого есть определение и основы для поиска', () => {
    expect(GLOSSARY.terms).toHaveLength(18);
    expect(new Set(GLOSSARY.terms.map((t) => t.id)).size).toBe(18);
    for (const t of GLOSSARY.terms) {
      expect(t.definition.length, t.term).toBeGreaterThan(20);
      expect(t.match.length, t.term).toBeGreaterThan(0);
    }
  });

  it('находит термины в разных формах, ё = е; текст склеивается обратно без потерь', () => {
    const text = 'Расчётное сопротивление стали и сочетания нагрузок по Еврокоду';
    const parts = highlightTerms(text);
    expect(parts.map((p) => p.text).join('')).toBe(text);
    const found = parts.filter((p) => p.termId).map((p) => [p.text, p.termId]);
    expect(found).toEqual([
      ['Расчётное сопротивление', 'resistance'],
      ['сочетания', 'combination'],
      ['нагрузок', 'load'],
      ['Еврокоду', 'eurocode'],
    ]);
  });

  it('длинное совпадение важнее короткого; каждый термин — один раз', () => {
    const parts = highlightTerms('Постоянные нагрузки и временные нагрузки');
    expect(parts.filter((p) => p.termId).map((p) => p.termId)).toEqual(['load-types', 'load']);
  });

  it('короткие термины — только целым словом: «НП» да, «нпк» нет', () => {
    expect(highlightTerms('НП к СП РК EN 1990').some((p) => p.termId === 'na')).toBe(true);
    expect(highlightTerms('нпк').some((p) => p.termId)).toBe(false);
  });

  it('заголовки каталога капсом тоже размечаются', () => {
    const parts = highlightTerms('ВОЗДЕЙСТВИЯ НА НЕСУЩИЕ КОНСТРУКЦИИ Часть 1-3. Снеговые нагрузки');
    expect(parts.find((p) => p.termId)?.text).toBe('ВОЗДЕЙСТВИЯ');
  });

  it('термин по id', () => {
    expect(findTerm('na')?.term).toBe('Национальное приложение (НП)');
    expect(findTerm('nope')).toBeUndefined();
  });

  it('разбор номера: части складываются в пример', () => {
    for (const g of GLOSSARY.numberGuide) {
      for (const p of g.parts) expect(g.example.includes(p.part), `${g.example}: ${p.part}`).toBe(true);
    }
  });
});

describe('недавно открытые', () => {
  it('открытый — первый, без повторов, не больше 10', () => {
    let list: string[] = [];
    for (let i = 0; i < 12; i++) list = pushRecent(list, `d${i}`);
    expect(list).toHaveLength(RECENT_MAX);
    expect(list[0]).toBe('d11');
    expect(pushRecent(list, 'd5')[0]).toBe('d5');
    expect(pushRecent(list, 'd5')).toHaveLength(RECENT_MAX);
  });

  it('сохранение; мусор и удалённые из каталога документы отбрасываются', () => {
    const known = new Set(['a', 'b']);
    expect(parseRecent(serializeRecent(['b', 'a']), known)).toEqual(['b', 'a']);
    expect(parseRecent(serializeRecent(['x', 'a']), known)).toEqual(['a']);
    expect(parseRecent('мусор', known)).toEqual([]);
    expect(parseRecent(null, known)).toEqual([]);
  });
});
