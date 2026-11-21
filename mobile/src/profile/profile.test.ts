import { describe, expect, it } from 'vitest';
import { courseLabel, parseProfile, profileSummary, serializeProfile, type Profile } from './profile';
import { SPECIALTIES, getSpecialty, isSpecialtyId } from './specialties';

describe('сохранение и чтение профиля', () => {
  it.each<Profile>([
    { role: 'student', specialtyId: 'rpzs', course: 2 },
    { role: 'student', specialtyId: 'other', course: 'master' },
    { role: 'specialist', specialtyId: 'tgv' },
  ])('сохранённый профиль читается обратно без изменений: %o', (profile) => {
    expect(parseProfile(serializeProfile(profile))).toEqual(profile);
  });

  it('у специалиста лишнее поле курса отбрасывается', () => {
    const raw = '{"version":2,"role":"specialist","specialtyId":"tgv","course":3}';
    expect(parseProfile(raw)).toEqual({ role: 'specialist', specialtyId: 'tgv' });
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
    ['нет версии', '{"role":"student","specialtyId":"rpzs","course":2}'],
    ['старый формат 1', '{"version":1,"role":"student","specialtyId":"rpzs"}'],
    ['неизвестная роль', '{"version":2,"role":"teacher","specialtyId":"rpzs"}'],
    ['неизвестная специальность', '{"version":2,"role":"student","specialtyId":"chemistry","course":1}'],
    ['старый код специальности', '{"version":2,"role":"student","specialtyId":"architecture","course":1}'],
    ['студент без курса', '{"version":2,"role":"student","specialtyId":"rpzs"}'],
    ['курс 6', '{"version":2,"role":"student","specialtyId":"rpzs","course":6}'],
    ['курс строкой', '{"version":2,"role":"student","specialtyId":"rpzs","course":"2"}'],
  ])('повреждённые данные (%s) → null, приложение заново спросит роль', (_name, raw) => {
    expect(parseProfile(raw)).toBeNull();
  });
});

describe('подписи профиля', () => {
  it('студент: роль · специальность · курс', () => {
    expect(profileSummary({ role: 'student', specialtyId: 'rpzs', course: 2 })).toBe(
      'Студент · РПЗС · 2 курс',
    );
  });

  it('магистрант', () => {
    expect(profileSummary({ role: 'student', specialtyId: 'arch', course: 'master' })).toBe(
      'Студент · Архитектура · Магистратура',
    );
  });

  it('специалист без курса', () => {
    expect(profileSummary({ role: 'specialist', specialtyId: 'tgv' })).toBe('Специалист · ТГВ');
  });

  it('названия курсов', () => {
    expect(courseLabel(1)).toBe('1 курс');
    expect(courseLabel(5)).toBe('5 курс');
    expect(courseLabel('master')).toBe('Магистратура');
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

  it('коды совпадают с кодами каталога норм (кроме «Другое»)', () => {
    expect(SPECIALTIES.map((s) => s.id)).toEqual([
      'tgv',
      'tpgs',
      'rpzs',
      'arch',
      'design',
      'geo',
      'other',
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
