/**
 * «Личность» пользователя: имя, аватар и отметка «приветствие показано».
 * Хранится отдельно от профиля (роль, группа, курс), поэтому старые профили не меняются.
 * Имя, как и ФИО, никогда не уходит на сервер и в Gemini.
 * Чистые функции без React и без доступа к памяти телефона — их проверяют тесты.
 */

export const NAME_MIN = 2;
export const NAME_MAX = 30;

/** Готовые аватары — файлы mobile/assets/avatars/avatar-01.png … avatar-06.png. */
export const PRESET_AVATARS = ['avatar-01', 'avatar-02', 'avatar-03', 'avatar-04', 'avatar-05', 'avatar-06'] as const;
export type PresetAvatarId = (typeof PRESET_AVATARS)[number];

export type Avatar =
  /** Один из готовых. */
  | { kind: 'preset'; id: PresetAvatarId }
  /** Своё фото: только имя файла в папке приложения (полный путь на iPhone может меняться). */
  | { kind: 'photo'; file: string }
  /** «Пропустить» — первая буква имени на цветном круге. */
  | { kind: 'initial' };

export interface Identity {
  name: string;
  /** null — аватар ещё не выбран (вход прервали после имени). */
  avatar: Avatar | null;
  /** Экран «Добро пожаловать» уже показан. */
  welcomed: boolean;
}

export const IDENTITY_FORMAT_VERSION = 1;

/** Имя без пробелов по краям и без двойных пробелов. */
export function normalizeName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/** Ошибка в имени (по-русски) или null, если имя подходит. */
export function validateName(raw: string): string | null {
  const name = normalizeName(raw);
  if (name.length === 0) return 'Введите имя';
  if ([...name].length < NAME_MIN) return `Имя — не короче ${NAME_MIN} символов`;
  if ([...name].length > NAME_MAX) return `Имя — не длиннее ${NAME_MAX} символов`;
  return null;
}

export function isPresetAvatarId(value: unknown): value is PresetAvatarId {
  return PRESET_AVATARS.includes(value as PresetAvatarId);
}

/** Имя файла своего фото: только буквы, цифры, дефис и точка — без папок. */
export function isAvatarFileName(value: unknown): value is string {
  return typeof value === 'string' && /^avatar-[A-Za-z0-9-]{1,40}\.jpg$/.test(value);
}

function readAvatar(value: unknown): Avatar | null {
  if (typeof value !== 'object' || value === null) return null;
  const a = value as Record<string, unknown>;
  if (a.kind === 'preset' && isPresetAvatarId(a.id)) return { kind: 'preset', id: a.id };
  if (a.kind === 'photo' && isAvatarFileName(a.file)) return { kind: 'photo', file: a.file };
  if (a.kind === 'initial') return { kind: 'initial' };
  return null;
}

export function serializeIdentity(identity: Identity): string {
  return JSON.stringify({ version: IDENTITY_FORMAT_VERSION, ...identity });
}

/** Прочитать сохранённую личность; нет, испорчена или имя не подходит — null. */
export function readIdentity(raw: string | null): Identity | null {
  if (raw === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  if (d.version !== IDENTITY_FORMAT_VERSION || typeof d.name !== 'string') return null;
  const name = normalizeName(d.name);
  if (validateName(name) !== null) return null;
  return { name, avatar: readAvatar(d.avatar), welcomed: d.welcomed === true };
}

/**
 * Куда вести при запуске, если профиль уже есть:
 *  - имени нет (пользователь из старой версии) — экран имени;
 *  - имя есть, аватара нет — экран аватара;
 *  - всё есть, но приветствие не показано — приветствие;
 *  - иначе — главная.
 */
export type IdentityStep = 'name' | 'avatar' | 'greeting' | 'done';

export function nextIdentityStep(identity: Identity | null): IdentityStep {
  if (identity === null) return 'name';
  if (identity.avatar === null) return 'avatar';
  if (!identity.welcomed) return 'greeting';
  return 'done';
}

/** Режим экранов имени и аватара: первый запуск, старый пользователь, правка из профиля. */
export type IdentityMode = 'first' | 'migrate' | 'edit';

export function parseIdentityMode(value: unknown): IdentityMode {
  return value === 'migrate' || value === 'edit' ? value : 'first';
}

/** Первая буква имени для аватара-буквы (заглавная); пусто — «?». */
export function initialOf(name: string): string {
  const first = [...normalizeName(name)][0];
  return first ? first.toLocaleUpperCase('ru-RU') : '?';
}

/**
 * Цвета круга для буквы: насыщенные, белая буква на них читается и в светлой, и в тёмной теме.
 * Цвет зависит только от имени — у одного имени всегда один цвет.
 */
export const INITIAL_COLORS = ['#2563EB', '#7C3AED', '#DB2777', '#DC2626', '#D97706', '#059669', '#0891B2', '#4F46E5'] as const;

export function initialColor(name: string): string {
  let h = 0;
  for (const ch of normalizeName(name).toLocaleLowerCase('ru-RU')) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return INITIAL_COLORS[h % INITIAL_COLORS.length];
}

/** Имя для PDF-отчёта: ФИО из настроек, а если его нет — имя. */
export function reportName(fullName: string, identity: Identity | null): string {
  return fullName.trim() || identity?.name || '';
}

/**
 * Строка «Выполнил: …» в шапке PDF — только ФИО или имя, без школы, группы и курса
 * (решение автора 2026-12-16). Пусто — строки «Выполнил» нет.
 */
export function reportAuthor(fullName: string, identity: Identity | null): string | undefined {
  return reportName(fullName, identity) || undefined;
}

/** Имя файла для нового своего фото (уникальное, чтобы картинка не взялась из кэша). */
export function newAvatarFileName(now: number = Date.now()): string {
  return `avatar-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}.jpg`;
}
