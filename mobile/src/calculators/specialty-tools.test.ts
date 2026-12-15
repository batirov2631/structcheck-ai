// «Расчёты» без скрытия: функции своей специальности сверху, чужие — в «Дополнительно».
import { describe, expect, it } from 'vitest';
import { searchTools, SPECIALTY_TOOLS, splitTools, type SpecialtyTool } from './specialty-tools';

const tool = (id: string, groups: string[]): SpecialtyTool => ({
  id,
  title: id,
  text: '',
  badge: '',
  href: '/steel-beam',
  groups,
  keywords: new RegExp(id),
});

describe('splitTools', () => {
  it('РПЗС: стальная балка сверху, блок «Дополнительно» пуст', () => {
    const { mine, extra } = splitTools('rpzs');
    expect(mine.map((t) => t.id)).toEqual(['steel-beam']);
    expect(extra).toEqual([]);
  });

  it.each(['tgv', 'tpgs', 'ad', 'kad', 'other'])('%s: балка не скрыта, а лежит в «Дополнительно → РПЗС»', (groupId) => {
    const { mine, extra } = splitTools(groupId);
    expect(mine).toEqual([]);
    expect(extra).toEqual([{ name: 'РПЗС', tools: [SPECIALTY_TOOLS[0]] }]);
  });

  it('ни одна функция не пропадает и не повторяется', () => {
    const tools = [tool('a', ['rpzs']), tool('b', ['tgv']), tool('c', ['tgv']), tool('d', ['rpzs', 'tgv'])];
    for (const g of ['rpzs', 'tgv', 'other']) {
      const { mine, extra } = splitTools(g, tools);
      const all = [...mine, ...extra.flatMap((x) => x.tools)].map((t) => t.id).sort();
      expect(all).toEqual(['a', 'b', 'c', 'd']);
    }
    expect(splitTools('other', tools).extra.map((x) => x.name)).toEqual(['РПЗС', 'ТГВ', 'РПЗС, ТГВ']);
  });
});

describe('searchTools', () => {
  it('балку находят все группы', () => {
    expect(searchTools('rpzs', 'балка').map((t) => t.id)).toEqual(['steel-beam']);
    expect(searchTools('tgv', 'двутавр').map((t) => t.id)).toEqual(['steel-beam']);
    expect(searchTools('other', 'давление')).toEqual([]);
    expect(searchTools('other', '  ')).toEqual([]);
  });
});
