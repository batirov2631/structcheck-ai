import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings, serializeSettings, type Settings } from './settings';

describe('настройки', () => {
  it('по умолчанию: семестр с 31.08.2026, чётность не изменена, тема как в системе, сервер не задан', () => {
    expect(parseSettings(null)).toEqual({
      semesterStart: '2026-08-31',
      paritySwapped: false,
      theme: 'system',
      serverUrl: '',
    });
  });

  it('сохранённые настройки читаются обратно', () => {
    const s: Settings = {
      semesterStart: '2027-01-25',
      paritySwapped: true,
      theme: 'dark',
      serverUrl: 'http://192.168.1.34:8787',
    };
    expect(parseSettings(serializeSettings(s))).toEqual(s);
  });

  it('старые настройки без адреса сервера читаются, адрес пустой', () => {
    const raw = '{"version":1,"semesterStart":"2027-01-25","paritySwapped":true,"theme":"dark"}';
    expect(parseSettings(raw)).toEqual({
      semesterStart: '2027-01-25',
      paritySwapped: true,
      theme: 'dark',
      serverUrl: '',
    });
  });

  it('мусор → значения по умолчанию', () => {
    expect(parseSettings('мусор')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('[]')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"version":5,"theme":"dark"}')).toEqual(DEFAULT_SETTINGS);
  });

  it('одно повреждённое поле не сбрасывает остальные', () => {
    const raw = '{"version":1,"semesterStart":"2027-02-30","paritySwapped":true,"theme":"синяя","serverUrl":5}';
    expect(parseSettings(raw)).toEqual({
      semesterStart: '2026-08-31',
      paritySwapped: true,
      theme: 'system',
      serverUrl: '',
    });
  });
});
