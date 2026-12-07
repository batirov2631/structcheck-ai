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
  /** Код доступа к ИИ (веб-версия, сервер на Render). Уходит только на наш сервер в заголовке. */
  accessCode: string;
  /** Экран «Код доступа» уже показывали при первом входе (ввели или пропустили). */
  accessAsked: boolean;
  /** Случайный номер устройства для лимита «30 запросов к ИИ в час». Не связан с человеком. */
  deviceId: string;
  /** Карточку «С чего начать» на экране «Сегодня» закрыли крестиком. */
  startCardHidden: boolean;
}

export const FULL_NAME_MAX = 80;
export const ACCESS_CODE_MAX = 64;

export const DEFAULT_SETTINGS: Settings = {
  semesterStart: '2026-08-31',
  paritySwapped: false,
  theme: 'system',
  serverMode: 'auto',
  serverUrl: '',
  fullName: '',
  accessCode: '',
  accessAsked: false,
  deviceId: '',
  startCardHidden: false,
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
    accessCode:
      typeof data.accessCode === 'string' && data.accessCode.length <= ACCESS_CODE_MAX ? data.accessCode : DEFAULT_SETTINGS.accessCode,
    accessAsked: data.accessAsked === true,
    deviceId: typeof data.deviceId === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(data.deviceId) ? data.deviceId : DEFAULT_SETTINGS.deviceId,
    startCardHidden: data.startCardHidden === true,
  };
}

/** Новый номер устройства: 32 случайных шестнадцатеричных знака (не связан с человеком). */
export function newDeviceId(random: () => number = Math.random): string {
  let id = '';
  for (let i = 0; i < 32; i++) id += Math.floor(random() * 16).toString(16);
  return `dev-${id}`;
}
