import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings, serializeSettings, type Settings } from './settings';

describe('настройки', () => {
  it('по умолчанию: семестр с 31.08.2026, чётность не изменена, тема как в системе', () => {
    expect(parseSettings(null)).toEqual({
      semesterStart: '2026-08-31',
      paritySwapped: false,
      theme: 'system',
    });
  });

  it('сохранённые настройки читаются обратно', () => {
    const s: Settings = { semesterStart: '2027-01-25', paritySwapped: true, theme: 'dark' };
    expect(parseSettings(serializeSettings(s))).toEqual(s);
  });

  it('мусор → значения по умолчанию', () => {
    expect(parseSettings('мусор')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('[]')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"version":5,"theme":"dark"}')).toEqual(DEFAULT_SETTINGS);
  });

  it('одно повреждённое поле не сбрасывает остальные', () => {
    const raw = '{"version":1,"semesterStart":"2027-02-30","paritySwapped":true,"theme":"синяя"}';
    expect(parseSettings(raw)).toEqual({
      semesterStart: '2026-08-31',
      paritySwapped: true,
      theme: 'system',
    });
  });
});
