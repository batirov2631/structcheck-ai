/**
 * Настройки приложения: начало семестра, чётность недели, тема.
 * Чистые функции без React — их проверяют тесты.
 */

// Относительный путь, а не '@/': так файл понимают и приложение, и тесты (Vitest).
import { isIsoDate, type IsoDate } from '../schedule/dates';

export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Как в системе',
  light: 'Светлая',
  dark: 'Тёмная',
};

export interface Settings {
  /** Дата начала семестра. Неделя № 1 — неделя этой даты. */
  semesterStart: IsoDate;
  /** «Не совпадает? Поменять чётность» — чётные и нечётные недели меняются местами. */
  paritySwapped: boolean;
  theme: ThemePreference;
  /** Адрес локального сервера ИИ-чата, например 'http://192.168.1.34:8787'. Пусто — не задан. */
  serverUrl: string;
}

export const DEFAULT_SETTINGS: Settings = {
  semesterStart: '2026-08-31',
  paritySwapped: false,
  theme: 'system',
  serverUrl: '',
};

const SETTINGS_FORMAT_VERSION = 1;

export function serializeSettings(settings: Settings): string {
  return JSON.stringify({ version: SETTINGS_FORMAT_VERSION, ...settings });
}

function isTheme(v: unknown): v is ThemePreference {
  return v === 'system' || v === 'light' || v === 'dark';
}

/** Каждое повреждённое поле заменяется значением по умолчанию, остальные сохраняются. */
export function parseSettings(raw: string | null): Settings {
  if (raw === null) return DEFAULT_SETTINGS;
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return DEFAULT_SETTINGS;
    }
    data = parsed as Record<string, unknown>;
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (data.version !== SETTINGS_FORMAT_VERSION) return DEFAULT_SETTINGS;

  return {
    semesterStart: isIsoDate(data.semesterStart)
      ? data.semesterStart
      : DEFAULT_SETTINGS.semesterStart,
    paritySwapped:
      typeof data.paritySwapped === 'boolean' ? data.paritySwapped : DEFAULT_SETTINGS.paritySwapped,
    theme: isTheme(data.theme) ? data.theme : DEFAULT_SETTINGS.theme,
    // Поля могло не быть в старых настройках — тогда пусто, остальное сохраняется.
    serverUrl:
      typeof data.serverUrl === 'string' && data.serverUrl.length <= 200
        ? data.serverUrl
        : DEFAULT_SETTINGS.serverUrl,
  };
}
