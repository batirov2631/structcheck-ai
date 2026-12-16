import { describe, expect, it } from 'vitest';
import { ALL_SCHOOLS } from '../profile/schools';
import { GENERAL_MODE_SUGGESTIONS, labelWords, suggestionsFor } from './suggestions';

const allSchools = ALL_SCHOOLS.map((s) => s.id);

describe('подсказки пустого ИИ-чата', () => {
  it.each(allSchools)('школа %s: 3 кнопки по 2–5 слов, без повторов, у каждой — полный вопрос', (id) => {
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
    for (const id of allSchools) {
      for (const x of suggestionsFor(id)) {
        expect(x.label).not.toMatch(/\d/);
        expect(x.question).not.toMatch(/\d/);
      }
    }
  });

  it('Школа строительства — подсказки автора; свои у архитектуры и дизайна; у инженерии и «Другое» — общие', () => {
    expect(suggestionsFor('construction').map((x) => x.label)).toEqual([
      'Предельный прогиб балки',
      'Постоянные и временные нагрузки',
      'Что такое Национальное приложение',
    ]);
    const general = suggestionsFor('other');
    expect(suggestionsFor('arch-design')).not.toEqual(general);
    expect(suggestionsFor('engineering')).toEqual(general);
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
