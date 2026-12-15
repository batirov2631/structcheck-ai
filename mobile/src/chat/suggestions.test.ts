import { describe, expect, it } from 'vitest';
import { OTHER_GROUP, SCHOOLS } from '../data/schools';
import { GENERAL_MODE_SUGGESTIONS, suggestionsFor } from './suggestions';

const allGroups = [...SCHOOLS.flatMap((s) => s.groups.map((g) => g.id)), OTHER_GROUP.id];

describe('примеры вопросов для ИИ-чата', () => {
  it.each(allGroups)('группа %s: 3–4 примера, без повторов', (id) => {
    const list = suggestionsFor(id);
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(list.length).toBeLessThanOrEqual(4);
    expect(new Set(list).size).toBe(list.length);
  });

  it('в примерах нет номеров документов и пунктов (вида 2.04-01 или 1993)', () => {
    for (const id of allGroups) {
      for (const q of suggestionsFor(id)) expect(q).not.toMatch(/\d/);
    }
  });

  it('свои примеры у РПЗС, ТГВ, ТПГС и Школы архитектуры и дизайна, у остальных — общие', () => {
    const general = suggestionsFor('kad');
    expect(suggestionsFor('rpzs')).not.toEqual(general);
    expect(suggestionsFor('tgv')).not.toEqual(general);
    expect(suggestionsFor('tpgs')).not.toEqual(general);
    expect(suggestionsFor('gd')).not.toEqual(general);
    expect(suggestionsFor('gd')).toEqual(suggestionsFor('dm'));
    expect(suggestionsFor('other')).toEqual(general);
    expect(general).toContain('Чем СП отличается от СН?');
  });
});

describe('примеры для режима «Любой вопрос»', () => {
  it('три вопроса автора', () => {
    expect(GENERAL_MODE_SUGGESTIONS).toEqual([
      'Объясни простыми словами, что такое момент инерции',
      'Как перевести 1 кН·м в кгс·м?',
      'Чем отличается упругий момент сопротивления от пластического?',
    ]);
  });
});
