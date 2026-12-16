import { describe, expect, it } from 'vitest';
import { OTHER_GROUP, SCHOOLS } from '../data/schools';
import { GENERAL_MODE_SUGGESTIONS, labelWords, suggestionsFor } from './suggestions';

const allGroups = [...SCHOOLS.flatMap((s) => s.groups.map((g) => g.id)), OTHER_GROUP.id];

describe('подсказки пустого ИИ-чата', () => {
  it.each(allGroups)('группа %s: 3 кнопки по 3–5 слов, без повторов, у каждой — полный вопрос', (id) => {
    const list = suggestionsFor(id);
    expect(list).toHaveLength(3);
    expect(new Set(list.map((x) => x.label)).size).toBe(3);
    for (const x of list) {
      expect(labelWords(x.label)).toBeGreaterThanOrEqual(2);
      expect(labelWords(x.label)).toBeLessThanOrEqual(5);
      expect(x.question.length).toBeGreaterThan(x.label.length - 1);
    }
  });

  it('в подсказках «По нормам» нет номеров документов и пунктов', () => {
    for (const id of allGroups) {
      for (const x of suggestionsFor(id)) {
        expect(x.label).not.toMatch(/\d/);
        expect(x.question).not.toMatch(/\d/);
      }
    }
  });

  it('у РПЗС — подсказки автора; свои у ТГВ, ТПГС и архитекторов, у остальных — общие', () => {
    expect(suggestionsFor('rpzs').map((x) => x.label)).toEqual([
      'Предельный прогиб балки',
      'Постоянные и временные нагрузки',
      'Что такое Национальное приложение',
    ]);
    const general = suggestionsFor('kad');
    expect(suggestionsFor('tgv')).not.toEqual(general);
    expect(suggestionsFor('tpgs')).not.toEqual(general);
    expect(suggestionsFor('gd')).not.toEqual(general);
    expect(suggestionsFor('gd')).toEqual(suggestionsFor('dm'));
    expect(suggestionsFor('other')).toEqual(general);
    expect(general.map((x) => x.question)).toContain('Чем СП отличается от СН?');
  });
});

describe('подсказки «Любой вопрос»', () => {
  it('три кнопки автора, 3–5 слов', () => {
    expect(GENERAL_MODE_SUGGESTIONS.map((x) => x.label)).toEqual(['Что такое момент инерции', '1 кН·м в кгс·м', 'Wpl и Wel — разница']);
    for (const x of GENERAL_MODE_SUGGESTIONS) expect(labelWords(x.label)).toBeLessThanOrEqual(5);
    expect(GENERAL_MODE_SUGGESTIONS[1].question).toBe('Как перевести 1 кН·м в кгс·м?');
  });
});
