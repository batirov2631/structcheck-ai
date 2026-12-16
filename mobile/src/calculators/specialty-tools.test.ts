// «Расчёты»: у каждой школы свой инструмент наверху, чужие — в «Дополнительно» с подписью школы.
import { describe, expect, it } from 'vitest';
import { searchTools, splitTools } from './specialty-tools';

const ids = (list: { id: string }[]) => list.map((t) => t.id);

describe('splitTools: инструменты по школам', () => {
  it('Школа строительства: балка наверху; координаты и лестница — в «Дополнительно» с подписью школы', () => {
    const { mine, extra } = splitTools('construction');
    expect(ids(mine)).toEqual(['steel-beam']);
    expect(extra.map((g) => [g.name, ids(g.tools)])).toEqual([
      ['Школа инженерии', ['coordinates']],
      ['Школа архитектуры и дизайна', ['stairs']],
    ]);
  });

  it('Школа инженерии: координаты наверху', () => {
    const { mine, extra } = splitTools('engineering');
    expect(ids(mine)).toEqual(['coordinates']);
    expect(extra.map((g) => g.name)).toEqual(['Школа строительства', 'Школа архитектуры и дизайна']);
  });

  it('Школа архитектуры и дизайна: лестница наверху', () => {
    const { mine, extra } = splitTools('arch-design');
    expect(ids(mine)).toEqual(['stairs']);
    expect(extra.map((g) => g.name)).toEqual(['Школа строительства', 'Школа инженерии']);
  });

  it('«Другое»: все инструменты одним списком, «Дополнительно» пуст', () => {
    const { mine, extra } = splitTools('other');
    expect(ids(mine)).toEqual(['steel-beam', 'coordinates', 'stairs']);
    expect(extra).toEqual([]);
  });

  it.each(['construction', 'engineering', 'arch-design', 'other'])('%s: ни один инструмент не пропадает и не повторяется', (s) => {
    const { mine, extra } = splitTools(s);
    expect([...ids(mine), ...extra.flatMap((g) => ids(g.tools))].sort()).toEqual(['coordinates', 'stairs', 'steel-beam']);
  });
});

describe('searchTools', () => {
  it('поиск находит инструменты любой школы, свои — первыми', () => {
    expect(ids(searchTools('engineering', 'балка'))).toEqual(['steel-beam']);
    expect(ids(searchTools('construction', 'площадь участка'))).toEqual(['coordinates']);
    expect(ids(searchTools('engineering', 'ступени'))).toEqual(['stairs']);
    expect(searchTools('other', 'давление')).toEqual([]);
    expect(searchTools('other', '  ')).toEqual([]);
  });
});
