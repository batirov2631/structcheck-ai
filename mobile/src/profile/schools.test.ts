import { describe, expect, it } from 'vitest';
import { OTHER_SCHOOL, SCHOOLS } from '../data/schools';
import { CATALOG } from '../norms/catalog';
import { ALL_SCHOOLS, findSchool, isSchoolId, normCodesForSchool, schoolForLegacyGroup, schoolName } from './schools';

describe('список школ (data/schools.ts)', () => {
  it('три школы и «Другое»; группы — только подпись', () => {
    expect(SCHOOLS.map((s) => [s.name, s.groups])).toEqual([
      ['Школа строительства', ['РПЗС', 'ТПГС', 'ТГВ', 'САДиА', 'ВИПУ', 'ИТС']],
      ['Школа инженерии', ['Кад', 'ГиК', 'ИДМП', 'РЭиТ', 'ИСМук', 'ЭМС', 'ПСМИК']],
      ['Школа архитектуры и дизайна', ['АЖиОЗ', 'ГД', 'АД', 'ДМ']],
    ]);
    expect(OTHER_SCHOOL.name).toBe('Другое');
  });

  it('коды школ — латиница, уникальные; старые коды групп не повторяются', () => {
    const ids = ALL_SCHOOLS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z-]+$/);
    const legacy = ALL_SCHOOLS.flatMap((s) => s.legacyGroupIds);
    expect(new Set(legacy).size).toBe(legacy.length);
    expect(legacy).toHaveLength(18);
  });

  it('поиск школы, название, старый код группы', () => {
    expect(findSchool('engineering')?.name).toBe('Школа инженерии');
    expect(isSchoolId('other')).toBe(true);
    expect(isSchoolId('rpzs')).toBe(false); // код группы — не школа
    expect(schoolName('arch-design')).toBe('Школа архитектуры и дизайна');
    expect(schoolForLegacyGroup('ismuk')).toBe('engineering');
    expect(schoolForLegacyGroup('neizvestno')).toBeUndefined();
    expect(schoolForLegacyGroup(5)).toBeUndefined();
  });
});

describe('нормы по школам', () => {
  it('строительства — rpzs, tpgs, tgv; инженерии — geo; архитектуры и дизайна — arch, design; «Другое» — только all', () => {
    expect(normCodesForSchool('construction')).toEqual(['rpzs', 'tpgs', 'tgv']);
    expect(normCodesForSchool('engineering')).toEqual(['geo']);
    expect(normCodesForSchool('arch-design')).toEqual(['arch', 'design']);
    expect(normCodesForSchool('other')).toEqual([]);
  });

  it('каждый код каталога (кроме all) привязан ровно к одной школе', () => {
    const catalogCodes = Object.keys(CATALOG.meta.specialtyCodes).filter((c) => c !== 'all');
    const used = SCHOOLS.flatMap((s) => s.normCodes);
    expect([...used].sort()).toEqual([...catalogCodes].sort());
  });
});
