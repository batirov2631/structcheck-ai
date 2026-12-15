// «Нормы» без скрытия: свои сверху, остальные — в «Дополнительно» по специальностям.
import { describe, expect, it } from 'vitest';
import { normCodesForGroup } from '../profile/groups';
import { CATALOG, filterAndGroup, splitBySpecialty, type NormsKind } from './catalog';

const ids = (groups: { documents: { id: string }[] }[]) => groups.flatMap((g) => g.documents.map((d) => d.id));

function split(groupId: string, kind: NormsKind = 'norms', query = '') {
  return splitBySpecialty(CATALOG, { kind, myCodes: normCodesForGroup(groupId), query });
}

describe('splitBySpecialty', () => {
  it('сверху — ровно то, что раньше показывал режим «Моя группа + общие»', () => {
    const { mine } = split('rpzs');
    const before = filterAndGroup(CATALOG, { kind: 'norms', codes: normCodesForGroup('rpzs'), query: '' });
    expect(mine).toEqual(before);
  });

  it.each(['rpzs', 'tgv', 'tpgs', 'ad', 'kad', 'other'])('группа %s: ни один документ не пропадает', (groupId) => {
    for (const kind of ['norms', 'gost'] as const) {
      const { mine, extra } = split(groupId, kind);
      const seen = new Set([...ids(mine), ...extra.flatMap((b) => ids(b.groups))]);
      const all = new Set(ids(filterAndGroup(CATALOG, { kind, codes: null, query: '' })));
      expect(seen).toEqual(all);
    }
  });

  it('в «Дополнительно» нет своих специальностей и документов, уже показанных сверху', () => {
    const { mine, extra } = split('rpzs');
    expect(extra.map((b) => b.code)).not.toContain('rpzs');
    expect(extra.map((b) => b.code)).not.toContain('all');
    const top = new Set(ids(mine));
    for (const b of extra) expect(ids(b.groups).some((id) => top.has(id))).toBe(false);
  });

  it('для РПЗС в «Дополнительно» — ТГВ, архитектура, дизайн, геодезия с названиями из каталога', () => {
    const names = split('rpzs').extra.map((b) => b.name);
    expect(names).toEqual(expect.arrayContaining(['ТГВ', 'Архитектура', 'Дизайн', 'Геодезия']));
  });

  it('у ТГВ стальные нормы (РПЗС) не скрыты, а лежат в «Дополнительно»', () => {
    const rpzs = split('tgv').extra.find((b) => b.code === 'rpzs');
    expect(rpzs).toBeDefined();
    expect(ids(rpzs!.groups).length).toBe(rpzs!.count);
    expect(rpzs!.count).toBeGreaterThan(0);
  });

  it('пустые специальности не показываются; поиск работает и в «Дополнительно»', () => {
    for (const b of split('other').extra) expect(b.count).toBeGreaterThan(0);
    const found = split('tgv', 'norms', '1993').extra.flatMap((b) => b.groups.flatMap((g) => g.documents));
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((d) => d.number.includes('1993') || d.title.includes('1993'))).toBe(true);
  });
});
