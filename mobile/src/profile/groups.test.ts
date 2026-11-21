import { describe, expect, it } from 'vitest';
import { OTHER_GROUP, SCHOOLS } from '../data/schools';
import { CATALOG } from '../norms/catalog';
import { findGroup, groupLabel, hasBeamCalc, isGroupId, normCodesForGroup } from './groups';

describe('список школ и групп (data/schools.ts)', () => {
  it('названия школ и групп — ровно как в списке автора', () => {
    expect(SCHOOLS.map((s) => [s.name, s.groups.map((g) => g.name)])).toEqual([
      ['Школа строительства', ['РПЗС', 'ТПГС', 'ТГВ', 'САДиА', 'ВИПУ', 'ИТС']],
      ['Школа инженерии', ['Кад', 'Гик', 'ИДМП', 'РЭиТ', 'ИСМук', 'ЭМС', 'ПСМИК']],
      ['Школа архитектуры и дизайна', ['АЖиОЗ', 'ГД', 'АД', 'ДМ']],
    ]);
    expect(OTHER_GROUP.name).toBe('Другое');
  });

  it('коды групп — латиница, уникальные (вместе с «Другое»)', () => {
    const ids = [...SCHOOLS.flatMap((s) => s.groups.map((g) => g.id)), OTHER_GROUP.id];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('коды школ — латиница, уникальные', () => {
    const ids = SCHOOLS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('поиск группы и подпись', () => {
    expect(findGroup('rpzs')?.school?.name).toBe('Школа строительства');
    expect(findGroup('other')?.school).toBeNull();
    expect(isGroupId('arch')).toBe(false); // старый код специальности — не группа
    expect(groupLabel('ismuk')).toBe('Школа инженерии · ИСМук');
    expect(groupLabel('other')).toBe('Другое');
  });
});

describe('соответствие групп и кодов каталога норм', () => {
  it('РПЗС, ТГВ, ТПГС — свои коды', () => {
    expect(normCodesForGroup('rpzs')).toEqual(['rpzs']);
    expect(normCodesForGroup('tgv')).toEqual(['tgv']);
    expect(normCodesForGroup('tpgs')).toEqual(['tpgs']);
  });

  it.each(['azhioz', 'gd', 'ad', 'dm'])('%s (Школа архитектуры и дизайна) — arch и design', (id) => {
    expect(normCodesForGroup(id)).toEqual(['arch', 'design']);
  });

  it.each(['sadia', 'vipu', 'its', 'kad', 'gik', 'idmp', 'reit', 'ismuk', 'ems', 'psmik', 'other'])(
    '%s — своих кодов нет (только документы all)',
    (id) => {
      expect(normCodesForGroup(id)).toEqual([]);
    },
  );

  it('все коды из schools.ts есть в norms-catalog.json', () => {
    const catalogCodes = Object.keys(CATALOG.meta.specialtyCodes);
    const used = SCHOOLS.flatMap((s) => [...(s.normCodes ?? []), ...s.groups.flatMap((g) => g.normCodes ?? [])]);
    for (const code of used) expect(catalogCodes).toContain(code);
  });

  it('geo пока не привязан ни к одной группе (ждём ответа автора)', () => {
    const all = [...SCHOOLS.flatMap((s) => s.groups.map((g) => g.id)), 'other'];
    expect(all.some((id) => normCodesForGroup(id).includes('geo'))).toBe(false);
  });

  it('расчёт балки — только у РПЗС', () => {
    expect(hasBeamCalc('rpzs')).toBe(true);
    expect(hasBeamCalc('tgv')).toBe(false);
    expect(hasBeamCalc('other')).toBe(false);
  });
});
