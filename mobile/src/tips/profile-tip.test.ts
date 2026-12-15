import { describe, expect, it } from 'vitest';
import { parseTips, TIPS_STORAGE_KEY } from './profile-tip';

describe('подсказка у аватарки', () => {
  it('показывали — только при {"profileTip":true}; мусор и пусто — не показывали', () => {
    expect(parseTips(JSON.stringify({ profileTip: true }))).toEqual({ profileTip: true });
    expect(parseTips(null)).toEqual({ profileTip: false });
    expect(parseTips('мусор')).toEqual({ profileTip: false });
    expect(parseTips('{"profileTip":"да"}')).toEqual({ profileTip: false });
  });

  it('ключ с префиксом structcheck. — «Сбросить все данные» удалит и его', () => {
    expect(TIPS_STORAGE_KEY.startsWith('structcheck.')).toBe(true);
  });
});
