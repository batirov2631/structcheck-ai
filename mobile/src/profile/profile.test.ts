import { describe, expect, it } from 'vitest';
import { parseProfile, serializeProfile, type Profile } from './profile';
import { SPECIALTIES, getSpecialty, isSpecialtyId } from './specialties';

describe('сохранение и чтение профиля', () => {
  it.each<Profile>([
    { role: 'student', specialtyId: 'rpzs' },
    { role: 'specialist', specialtyId: 'tgv' },
    { role: 'student', specialtyId: 'other' },
  ])('сохранённый профиль читается обратно без изменений: %o', (profile) => {
    expect(parseProfile(serializeProfile(profile))).toEqual(profile);
  });

  it('данных нет (первый запуск) → null', () => {
    expect(parseProfile(null)).toBeNull();
  });

  it.each([
    ['не JSON', 'привет'],
    ['пустая строка', ''],
    ['число', '42'],
    ['null', 'null'],
    ['массив', '[]'],
    ['нет версии', '{"role":"student","specialtyId":"rpzs"}'],
    ['другая версия формата', '{"version":2,"role":"student","specialtyId":"rpzs"}'],
    ['неизвестная роль', '{"version":1,"role":"teacher","specialtyId":"rpzs"}'],
    ['неизвестная специальность', '{"version":1,"role":"student","specialtyId":"chemistry"}'],
    ['специальность по-русски вместо кода', '{"version":1,"role":"student","specialtyId":"РПЗС"}'],
  ])('повреждённые данные (%s) → null, приложение заново спросит роль', (_name, raw) => {
    expect(parseProfile(raw)).toBeNull();
  });
});

describe('список специальностей', () => {
  it('содержит нужные пункты в нужном порядке', () => {
    expect(SPECIALTIES.map((s) => s.shortName)).toEqual([
      'ТГВ',
      'ТПГС',
      'РПЗС',
      'Архитектура',
      'Дизайн',
      'Геодезия',
      'Другое',
    ]);
  });

  it('коды не повторяются', () => {
    const ids = SPECIALTIES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('поиск по коду', () => {
    expect(isSpecialtyId('rpzs')).toBe(true);
    expect(isSpecialtyId('nope')).toBe(false);
    expect(getSpecialty('rpzs').shortName).toBe('РПЗС');
  });
});
