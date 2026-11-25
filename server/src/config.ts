/**
 * Настройки сервера из .env. Название модели не вшито в код — только из GEMINI_MODEL.
 * Ключ может быть пустым: сервер запустится, а /api/chat ответит «ключ не задан» —
 * так приложение может показать понятную ошибку.
 */

export interface Config {
  apiKey: string;
  model: string;
  /** Запасная модель на случай, если основная перегружена. Пусто — без запасной. */
  fallbackModel: string;
  port: number;
  perMinute: number;
  perDay: number;
  /** Код доступа (Render). Пусто — сервер на ноутбуке, код не нужен. */
  accessCode?: string;
  /** Сколько запросов к ИИ в час с одного устройства (только с кодом доступа). */
  aiPerHourDevice?: number;
  /** Запасной лимит в час с одного IP (на показе много телефонов в одной сети — с запасом). */
  aiPerHourIp?: number;
  /** Дополнительные разрешённые Origin для CORS (кроме *.expo.app и localhost), через запятую. */
  allowedOrigins?: string[];
}

export type ConfigResult = { ok: true; config: Config } | { ok: false; errors: string[] };

function positiveInt(raw: string | undefined, fallback: number): number | null {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function loadConfig(env: Record<string, string | undefined>): ConfigResult {
  const errors: string[] = [];

  const model = (env.GEMINI_MODEL ?? '').trim();
  if (model === '') {
    errors.push('Не задана модель: впишите в server/.env строку GEMINI_MODEL=… (см. .env.example).');
  } else if (!/^[a-z0-9.-]+$/i.test(model)) {
    errors.push(`GEMINI_MODEL выглядит странно: «${model}». Пример: gemini-3.8-flash`);
  }

  const fallbackModel = (env.GEMINI_FALLBACK_MODEL ?? '').trim();
  if (fallbackModel !== '' && !/^[a-z0-9.-]+$/i.test(fallbackModel)) {
    errors.push(`GEMINI_FALLBACK_MODEL выглядит странно: «${fallbackModel}». Пример: gemini-3.5-flash-lite`);
  }

  const port = positiveInt(env.PORT, 8787);
  if (port === null || port > 65535) errors.push('PORT должен быть числом от 1 до 65535.');

  const perMinute = positiveInt(env.RATE_LIMIT_PER_MINUTE, 5);
  if (perMinute === null) errors.push('RATE_LIMIT_PER_MINUTE должен быть целым числом больше 0.');

  const perDay = positiveInt(env.RATE_LIMIT_PER_DAY, 100);
  if (perDay === null) errors.push('RATE_LIMIT_PER_DAY должен быть целым числом больше 0.');

  const aiPerHourDevice = positiveInt(env.AI_PER_HOUR_DEVICE, 30);
  if (aiPerHourDevice === null) errors.push('AI_PER_HOUR_DEVICE должен быть целым числом больше 0.');
  const aiPerHourIp = positiveInt(env.AI_PER_HOUR_IP, 150);
  if (aiPerHourIp === null) errors.push('AI_PER_HOUR_IP должен быть целым числом больше 0.');

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    config: {
      apiKey: (env.GEMINI_API_KEY ?? '').trim(),
      model,
      fallbackModel: fallbackModel === model ? '' : fallbackModel,
      port: port as number,
      perMinute: perMinute as number,
      perDay: perDay as number,
      accessCode: (env.ACCESS_CODE ?? '').trim(),
      aiPerHourDevice: aiPerHourDevice as number,
      aiPerHourIp: aiPerHourIp as number,
      allowedOrigins: (env.ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((o) => o.trim())
        .filter((o) => /^https?:\/\/[^\s/]+$/.test(o)),
    },
  };
}
