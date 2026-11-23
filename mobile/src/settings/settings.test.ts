import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings, serializeSettings, type Settings } from './settings';

describe('настройки', () => {
  it('по умолчанию: семестр с 31.08.2026, чётность не изменена, тема как в системе, сервер — «Авто»', () => {
    expect(parseSettings(null)).toEqual({
      semesterStart: '2026-08-31',
      paritySwapped: false,
      theme: 'system',
      serverMode: 'auto',
      serverUrl: '',
      fullName: '',
    });
  });

  it('сохранённые настройки читаются обратно', () => {
    const s: Settings = {
      semesterStart: '2027-01-25',
      paritySwapped: true,
      theme: 'dark',
      serverMode: 'manual',
      serverUrl: 'http://192.168.1.34:8787',
      fullName: 'Иванов Иван Иванович',
    };
    expect(parseSettings(serializeSettings(s))).toEqual(s);
  });

  it('ФИО длиннее 80 символов обрезается', () => {
    const raw = JSON.stringify({ version: 1, fullName: 'Я'.repeat(200) });
    expect(parseSettings(raw).fullName).toHaveLength(80);
  });

  it('старые настройки без режима сервера → «Авто», ручной адрес сохраняется как запасной', () => {
    const raw = '{"version":1,"semesterStart":"2027-01-25","paritySwapped":true,"theme":"dark","serverUrl":"http://1.2.3.4:8787"}';
    expect(parseSettings(raw)).toEqual({
      semesterStart: '2027-01-25',
      paritySwapped: true,
      theme: 'dark',
      serverMode: 'auto',
      serverUrl: 'http://1.2.3.4:8787',
      fullName: '',
    });
  });

  it('мусор → значения по умолчанию', () => {
    expect(parseSettings('мусор')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('[]')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"version":5,"theme":"dark"}')).toEqual(DEFAULT_SETTINGS);
  });

  it('одно повреждённое поле не сбрасывает остальные', () => {
    const raw =
      '{"version":1,"semesterStart":"2027-02-30","paritySwapped":true,"theme":"синяя","serverMode":"x","serverUrl":5}';
    expect(parseSettings(raw)).toEqual({
      semesterStart: '2026-08-31',
      paritySwapped: true,
      theme: 'system',
      serverMode: 'auto',
      serverUrl: '',
      fullName: '',
    });
  });
});
