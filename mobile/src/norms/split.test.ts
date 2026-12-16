// «Нормы» без скрытия: свои (школы) сверху, остальные — в «Дополнительно» по школам.
import { describe, expect, it } from 'vitest';
import { normCodesForSchool } from '../profile/schools';
import { CATALOG, filterAndGroup, splitBySchool, type NormsKind } from './catalog';

const ids = (groups: { documents: { id: string }[] }[]) => groups.flatMap((g) => g.documents.map((d) => d.id));

function split(schoolId: string, kind: NormsKind = 'norms', query = '') {
  return splitBySchool(CATALOG, { kind, schoolId, query });
}

describe('splitBySchool', () => {
  it('сверху — документы своей школы и общие', () => {
    const { mine } = split('construction');
    expect(mine).toEqual(filterAndGroup(CATALOG, { kind: 'norms', codes: normCodesForSchool('construction'), query: '' }));
    const docs = mine.flatMap((g) => g.documents);
    expect(docs.some((d) => d.number.startsWith('СП РК EN 1993-1-1'))).toBe(true); // rpzs
    expect(docs.some((d) => d.subgroup?.startsWith('4.'))).toBe(true); // ТГВ — та же школа
  });

  it('Школа инженерии: геодезия (geo) — своя', () => {
    const docs = split('engineering').mine.flatMap((g) => g.documents);
    expect(docs.some((d) => d.specialties.includes('geo'))).toBe(true);
  });

  it.each(['construction', 'engineering', 'arch-design', 'other'])('школа %s: ни один документ не пропадает', (schoolId) => {
    for (const kind of ['norms', 'gost'] as const) {
      const { mine, extra } = split(schoolId, kind);
      const seen = new Set([...ids(mine), ...extra.flatMap((b) => ids(b.groups))]);
      const all = new Set(ids(filterAndGroup(CATALOG, { kind, codes: null, query: '' })));
      expect(seen).toEqual(all);
    }
  });

  it('в «Дополнительно» — другие школы по названию, без своей и без показанного сверху', () => {
    const { mine, extra } = split('construction');
    expect(extra.map((b) => b.name)).toEqual(['Школа инженерии', 'Школа архитектуры и дизайна']);
    const top = new Set(ids(mine));
    for (const b of extra) expect(ids(b.groups).some((id) => top.has(id))).toBe(false);
  });

  it('«Другое»: сверху только общие, в «Дополнительно» — все три школы', () => {
    const { mine, extra } = split('other');
    expect(mine.flatMap((g) => g.documents).every((d) => d.specialties.includes('all'))).toBe(true);
    expect(extra.map((b) => b.code)).toEqual(['construction', 'engineering', 'arch-design']);
  });

  it('у Школы архитектуры и дизайна стальные нормы не скрыты, а лежат в «Дополнительно → Школа строительства»', () => {
    const b = split('arch-design').extra.find((x) => x.code === 'construction');
    expect(b!.groups.flatMap((g) => g.documents).some((d) => d.number.startsWith('СП РК EN 1993-1-1'))).toBe(true);
    expect(ids(b!.groups).length).toBe(b!.count);
  });

  it('пустые блоки не показываются; поиск работает и в «Дополнительно»', () => {
    for (const b of split('other').extra) expect(b.count).toBeGreaterThan(0);
    const found = split('engineering', 'norms', '1993').extra.flatMap((b) => b.groups.flatMap((g) => g.documents));
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((d) => d.number.includes('1993') || d.title.includes('1993'))).toBe(true);
  });
});
