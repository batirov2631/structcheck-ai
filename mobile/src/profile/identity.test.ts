import { describe, expect, it } from 'vitest';
import {
  initialColor,
  initialOf,
  INITIAL_COLORS,
  isAvatarFileName,
  NAME_MAX,
  newAvatarFileName,
  nextIdentityStep,
  normalizeName,
  readIdentity,
  reportAuthor,
  reportName,
  serializeIdentity,
  validateName,
  type Identity,
} from './identity';
import { readProfile, serializeProfile } from './profile';

describe('имя', () => {
  it('пробелы по краям убираются, двойные — схлопываются', () => {
    expect(normalizeName('  Айгерим   Сапарова ')).toBe('Айгерим Сапарова');
  });

  it('обязательно, от 2 до 30 символов', () => {
    expect(validateName('   ')).toBe('Введите имя');
    expect(validateName('А')).toMatch(/не короче 2/);
    expect(validateName('Ай')).toBeNull();
    expect(validateName('я'.repeat(NAME_MAX))).toBeNull();
    expect(validateName('я'.repeat(NAME_MAX + 1))).toMatch(/не длиннее 30/);
    // казахские буквы и эмодзи считаются по одному символу
    expect(validateName('Әл')).toBeNull();
    expect(validateName('😀')).toMatch(/не короче/);
  });
});

describe('сохранение имени и аватара', () => {
  const all: Identity[] = [
    { name: 'Айгерим', avatar: { kind: 'preset', id: 'avatar-03' }, welcomed: true },
    { name: 'Данияр', avatar: { kind: 'photo', file: 'avatar-lx2k-ab12.jpg' }, welcomed: false },
    { name: 'Ли', avatar: { kind: 'initial' }, welcomed: true },
    { name: 'Арман', avatar: null, welcomed: false },
  ];

  it('сохранили → прочитали то же самое', () => {
    for (const identity of all) expect(readIdentity(serializeIdentity(identity))).toEqual(identity);
  });

  it('нет записи, испорченная, чужая версия, плохое имя — null', () => {
    expect(readIdentity(null)).toBeNull();
    expect(readIdentity('{не json')).toBeNull();
    expect(readIdentity('[]')).toBeNull();
    expect(readIdentity(JSON.stringify({ version: 99, name: 'Айгерим' }))).toBeNull();
    expect(readIdentity(JSON.stringify({ version: 1, name: 'А' }))).toBeNull();
  });

  it('неизвестный аватар или путь с папками — «аватар не выбран», имя сохраняется', () => {
    const bad = (avatar: unknown) => readIdentity(JSON.stringify({ version: 1, name: 'Айгерим', avatar, welcomed: true }));
    expect(bad({ kind: 'preset', id: 'avatar-99' })?.avatar).toBeNull();
    expect(bad({ kind: 'photo', file: '../../secret.jpg' })?.avatar).toBeNull();
    expect(bad('кот')?.avatar).toBeNull();
    expect(bad({ kind: 'preset', id: 'avatar-99' })?.name).toBe('Айгерим');
  });

  it('имя файла своего фото — без папок, .jpg', () => {
    const f = newAvatarFileName(1_700_000_000_000);
    expect(isAvatarFileName(f)).toBe(true);
    expect(isAvatarFileName('avatars/avatar-1.jpg')).toBe(false);
  });
});

describe('шаги после запуска', () => {
  it('нет имени → имя; нет аватара → аватар; не поздоровались → приветствие; иначе — готово', () => {
    expect(nextIdentityStep(null)).toBe('name');
    expect(nextIdentityStep({ name: 'Ай', avatar: null, welcomed: false })).toBe('avatar');
    expect(nextIdentityStep({ name: 'Ай', avatar: { kind: 'initial' }, welcomed: false })).toBe('greeting');
    expect(nextIdentityStep({ name: 'Ай', avatar: { kind: 'initial' }, welcomed: true })).toBe('done');
  });

  it('старый пользователь: профиль читается как раньше, имени нет → спрашиваем имя', () => {
    const oldProfile = '{"version":3,"role":"student","groupId":"rpzs","course":2}';
    const loaded = readProfile(oldProfile);
    expect(loaded).toEqual({ kind: 'ok', profile: { role: 'student', schoolId: 'construction', course: 2 }, migrated: true });
    expect(nextIdentityStep(readIdentity(null))).toBe('name');
  });
});

describe('аватар-буква и имя в PDF', () => {
  it('первая буква — заглавная; пустое имя — «?»', () => {
    expect(initialOf('  айгерим')).toBe('А');
    expect(initialOf('әлия')).toBe('Ә');
    expect(initialOf('')).toBe('?');
  });

  it('цвет: из списка и всегда один для одного имени', () => {
    expect(INITIAL_COLORS).toContain(initialColor('Айгерим'));
    expect(initialColor('Айгерим')).toBe(initialColor(' айгерим '));
  });

  it('ФИО для PDF пустое — подставляется имя', () => {
    const me: Identity = { name: 'Айгерим', avatar: null, welcomed: true };
    expect(reportName('', me)).toBe('Айгерим');
    expect(reportName('  ', me)).toBe('Айгерим');
    expect(reportName('Сапарова А. К.', me)).toBe('Сапарова А. К.');
    expect(reportName('', null)).toBe('');
  });

  it('шапка PDF: «Выполнил» — только ФИО или имя, без школы и курса; без имени — строки нет', () => {
    const me: Identity = { name: 'Айгерим', avatar: null, welcomed: true };
    expect(reportAuthor('Сапарова А. К.', me)).toBe('Сапарова А. К.');
    expect(reportAuthor('', me)).toBe('Айгерим');
    expect(reportAuthor('', null)).toBeUndefined();
  });
});
