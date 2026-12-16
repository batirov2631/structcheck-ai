import { describe, expect, it } from 'vitest';
import {
  courseLabel,
  parseCourseParam,
  profileSummary,
  readProfile,
  schoolAndCourse,
  serializeProfile,
  type Profile,
} from './profile';

describe('сохранение и чтение профиля (формат 4: школа)', () => {
  it.each<Profile>([
    { role: 'student', schoolId: 'construction', course: 2 },
    { role: 'student', schoolId: 'other', course: 'master' },
    { role: 'specialist', schoolId: 'engineering' },
  ])('сохранённый профиль читается обратно без изменений: %o', (profile) => {
    expect(readProfile(serializeProfile(profile))).toEqual({ kind: 'ok', profile, migrated: false });
  });

  it('в сохранённом профиле нет поля группы', () => {
    const raw = serializeProfile({ role: 'student', schoolId: 'arch-design', course: 3 });
    expect(JSON.parse(raw)).toEqual({ version: 4, role: 'student', schoolId: 'arch-design', course: 3 });
  });

  it('у специалиста лишнее поле курса отбрасывается', () => {
    const raw = '{"version":4,"role":"specialist","schoolId":"engineering","course":3}';
    expect(readProfile(raw)).toEqual({ kind: 'ok', profile: { role: 'specialist', schoolId: 'engineering' }, migrated: false });
  });

  it('нет данных или мусор → обычный первый вход', () => {
    expect(readProfile(null)).toEqual({ kind: 'none' });
    expect(readProfile('привет')).toEqual({ kind: 'none' });
    expect(readProfile('[]')).toEqual({ kind: 'none' });
    expect(readProfile('{"version":4,"role":"teacher","schoolId":"construction"}')).toEqual({ kind: 'none' });
    expect(readProfile('{"version":99,"role":"student","schoolId":"construction","course":1}')).toEqual({ kind: 'none' });
  });

  it('неизвестная школа → спросить школу, роль и курс сохранить', () => {
    const raw = '{"version":4,"role":"student","schoolId":"stary-kod","course":4}';
    expect(readProfile(raw)).toEqual({ kind: 'needs-school', role: 'student', course: 4 });
  });
});

describe('перенос профиля с группой (формат 3) — без повторной регистрации', () => {
  it.each([
    ['rpzs', 'construction'],
    ['tpgs', 'construction'],
    ['tgv', 'construction'],
    ['sadia', 'construction'],
    ['vipu', 'construction'],
    ['its', 'construction'],
    ['kad', 'engineering'],
    ['gik', 'engineering'],
    ['idmp', 'engineering'],
    ['reit', 'engineering'],
    ['ismuk', 'engineering'],
    ['ems', 'engineering'],
    ['psmik', 'engineering'],
    ['azhioz', 'arch-design'],
    ['gd', 'arch-design'],
    ['ad', 'arch-design'],
    ['dm', 'arch-design'],
    ['other', 'other'],
  ])('группа %s → школа %s, курс сохраняется', (groupId, schoolId) => {
    const raw = `{"version":3,"role":"student","groupId":"${groupId}","course":2}`;
    expect(readProfile(raw)).toEqual({ kind: 'ok', profile: { role: 'student', schoolId, course: 2 }, migrated: true });
  });

  it('специалист с группой → школа', () => {
    const raw = '{"version":3,"role":"specialist","groupId":"gd"}';
    expect(readProfile(raw)).toEqual({ kind: 'ok', profile: { role: 'specialist', schoolId: 'arch-design' }, migrated: true });
  });

  it('пересохранённый профиль — формат 4 без группы', () => {
    const loaded = readProfile('{"version":3,"role":"student","groupId":"rpzs","course":2}');
    if (loaded.kind !== 'ok') throw new Error('не перенёсся');
    expect(JSON.parse(serializeProfile(loaded.profile))).not.toHaveProperty('groupId');
  });

  it('неизвестный код группы → один раз спросить школу, роль и курс сохранить', () => {
    const raw = '{"version":3,"role":"student","groupId":"stary-kod","course":4}';
    expect(readProfile(raw)).toEqual({ kind: 'needs-school', role: 'student', course: 4 });
  });
});

describe('перенос старого профиля (форматы 1–2: специальность)', () => {
  it.each([
    ['rpzs', 'construction'],
    ['tgv', 'construction'],
    ['tpgs', 'construction'],
    ['arch', 'arch-design'],
    ['design', 'arch-design'],
    ['geo', 'engineering'],
    ['other', 'other'],
  ])('%s → %s', (code, schoolId) => {
    const raw = `{"version":2,"role":"student","specialtyId":"${code}","course":3}`;
    expect(readProfile(raw)).toEqual({ kind: 'ok', profile: { role: 'student', schoolId, course: 3 }, migrated: true });
  });

  it('формат 1 (без курса) у студента → спросить школу и курс', () => {
    const raw = '{"version":1,"role":"student","specialtyId":"rpzs"}';
    expect(readProfile(raw)).toEqual({ kind: 'needs-school', role: 'student' });
  });
});

describe('подписи профиля', () => {
  it('студент: роль · школа · курс', () => {
    expect(profileSummary({ role: 'student', schoolId: 'construction', course: 2 })).toBe('Студент · Школа строительства · 2 курс');
    expect(schoolAndCourse({ role: 'student', schoolId: 'arch-design', course: 'master' })).toBe('Школа архитектуры и дизайна · Магистратура');
  });

  it('специалист без курса; «Другое»', () => {
    expect(profileSummary({ role: 'specialist', schoolId: 'engineering' })).toBe('Специалист · Школа инженерии');
    expect(profileSummary({ role: 'student', schoolId: 'other', course: 1 })).toBe('Студент · Другое · 1 курс');
  });

  it('названия курсов и курс из адреса', () => {
    expect(courseLabel(1)).toBe('1 курс');
    expect(courseLabel('master')).toBe('Магистратура');
    expect(parseCourseParam('2')).toBe(2);
    expect(parseCourseParam('master')).toBe('master');
    expect(parseCourseParam('6')).toBeUndefined();
    expect(parseCourseParam('')).toBeUndefined();
    expect(parseCourseParam(undefined)).toBeUndefined();
  });
});
