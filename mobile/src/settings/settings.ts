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
  /** «Авто» — адрес сервера ИИ по адресу Expo; «Вручную» — serverUrl. */
  serverMode: 'auto' | 'manual';
  /** Адрес сервера ИИ-чата для режима «Вручную», например 'http://192.168.1.34:8787'. */
  serverUrl: string;
  /**
   * ФИО для PDF-отчётов (необязательно). Хранится только на телефоне и попадает
   * только в PDF — на сервер и в Gemini не отправляется.
   */
  fullName: string;
}

export const FULL_NAME_MAX = 80;

export const DEFAULT_SETTINGS: Settings = {
  semesterStart: '2026-08-31',
  paritySwapped: false,
  theme: 'system',
  serverMode: 'auto',
  serverUrl: '',
  fullName: '',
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
    // Полей могло не быть в старых настройках — тогда «Авто» и пустой адрес, остальное сохраняется.
    serverMode: data.serverMode === 'manual' ? 'manual' : DEFAULT_SETTINGS.serverMode,
    serverUrl:
      typeof data.serverUrl === 'string' && data.serverUrl.length <= 200
        ? data.serverUrl
        : DEFAULT_SETTINGS.serverUrl,
    fullName:
      typeof data.fullName === 'string' ? data.fullName.slice(0, FULL_NAME_MAX) : DEFAULT_SETTINGS.fullName,
  };
}
