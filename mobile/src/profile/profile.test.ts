import { describe, expect, it } from 'vitest';
import {
  courseLabel,
  parseCourseParam,
  profileSummary,
  readProfile,
  serializeProfile,
  type Profile,
} from './profile';

describe('сохранение и чтение профиля (формат 3)', () => {
  it.each<Profile>([
    { role: 'student', groupId: 'rpzs', course: 2 },
    { role: 'student', groupId: 'other', course: 'master' },
    { role: 'specialist', groupId: 'kad' },
  ])('сохранённый профиль читается обратно без изменений: %o', (profile) => {
    expect(readProfile(serializeProfile(profile))).toEqual({ kind: 'ok', profile, migrated: false });
  });

  it('у специалиста лишнее поле курса отбрасывается', () => {
    const raw = '{"version":3,"role":"specialist","groupId":"tgv","course":3}';
    expect(readProfile(raw)).toEqual({
      kind: 'ok',
      profile: { role: 'specialist', groupId: 'tgv' },
      migrated: false,
    });
  });

  it('нет данных или мусор → обычный первый вход', () => {
    expect(readProfile(null)).toEqual({ kind: 'none' });
    expect(readProfile('привет')).toEqual({ kind: 'none' });
    expect(readProfile('[]')).toEqual({ kind: 'none' });
    expect(readProfile('{"version":3,"role":"teacher","groupId":"rpzs"}')).toEqual({ kind: 'none' });
    expect(readProfile('{"version":99,"role":"student","groupId":"rpzs","course":1}')).toEqual({
      kind: 'none',
    });
  });

  it('группы больше нет в списке (переименовали код) → спросить группу, роль и курс сохранить', () => {
    const raw = '{"version":3,"role":"student","groupId":"stary-kod","course":4}';
    expect(readProfile(raw)).toEqual({ kind: 'needs-group', role: 'student', course: 4 });
  });
});

describe('перенос старого профиля (формат 2: специальность)', () => {
  it('РПЗС совпадает с новой группой → переносится сам, курс сохраняется', () => {
    const raw = '{"version":2,"role":"student","specialtyId":"rpzs","course":2}';
    expect(readProfile(raw)).toEqual({
      kind: 'ok',
      profile: { role: 'student', groupId: 'rpzs', course: 2 },
      migrated: true,
    });
  });

  it.each(['tgv', 'tpgs', 'other'])('%s совпадает с новой группой → переносится сам', (code) => {
    const raw = `{"version":2,"role":"specialist","specialtyId":"${code}"}`;
    expect(readProfile(raw)).toEqual({
      kind: 'ok',
      profile: { role: 'specialist', groupId: code },
      migrated: true,
    });
  });

  it.each([
    ['Архитектура', 'arch'],
    ['Дизайн', 'design'],
    ['Геодезия', 'geo'],
  ])('%s (%s) нет в новом списке → спросить школу и группу, роль и курс сохранить', (_name, code) => {
    const raw = `{"version":2,"role":"student","specialtyId":"${code}","course":3}`;
    expect(readProfile(raw)).toEqual({ kind: 'needs-group', role: 'student', course: 3 });
  });

  it('специалист со старой специальностью → спросить группу, роль сохранить', () => {
    const raw = '{"version":2,"role":"specialist","specialtyId":"arch"}';
    expect(readProfile(raw)).toEqual({ kind: 'needs-group', role: 'specialist' });
  });

  it('формат 1 (без курса) → спросить группу (и курс)', () => {
    const raw = '{"version":1,"role":"student","specialtyId":"rpzs"}';
    expect(readProfile(raw)).toEqual({ kind: 'needs-group', role: 'student' });
  });
});

describe('подписи профиля', () => {
  it('студент: роль · школа · группа · курс', () => {
    expect(profileSummary({ role: 'student', groupId: 'rpzs', course: 2 })).toBe(
      'Студент · Школа строительства · РПЗС · 2 курс',
    );
  });

  it('магистрант Школы архитектуры и дизайна', () => {
    expect(profileSummary({ role: 'student', groupId: 'gd', course: 'master' })).toBe(
      'Студент · Школа архитектуры и дизайна · ГД · Магистратура',
    );
  });

  it('специалист без курса', () => {
    expect(profileSummary({ role: 'specialist', groupId: 'kad' })).toBe(
      'Специалист · Школа инженерии · Кад',
    );
  });

  it('«Другое» — без школы', () => {
    expect(profileSummary({ role: 'student', groupId: 'other', course: 1 })).toBe(
      'Студент · Другое · 1 курс',
    );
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
