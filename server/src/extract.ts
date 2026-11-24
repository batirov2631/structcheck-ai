/**
 * Распознавание исходных данных по фото (эскиз, условие задачи).
 * Gemini возвращает строго JSON: для каждого поля — значение, единицу как на фото
 * и уверенность. Не видно или непонятно — пусто, не угадывать.
 * Считает потом не ИИ, а приложение — по кнопке «Рассчитать» (правило 1 CLAUDE.md).
 * Чистые функции — их проверяют тесты.
 */

export interface ExtractFieldSpec {
  /** Ключ поля формы, например 'L'. */
  key: string;
  /** Подпись, например 'Пролёт L'. */
  label: string;
  /** Допустимые единицы, как их понимает приложение, например ['м', 'см', 'мм']. Для текста — пусто. */
  units: string[];
  /** 'text' — подпись с фото (обозначение профиля, марка стали). По умолчанию число. */
  kind?: 'number' | 'text';
  /** Для текста: допустимые значения (например, S235/S275/S355). Другое — пусто. */
  options?: string[];
}

export interface ExtractRequest {
  /** Фото в base64 (без префикса data:). */
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png';
  calcId: string;
  /** Название расчёта для подсказки модели, например «Балка: момент, поперечная сила, прогиб». */
  calcTitle: string;
  fields: ExtractFieldSpec[];
}

export type Confidence = 'high' | 'medium' | 'low';

export interface ExtractedField {
  value: number | null;
  /** Текстовое поле: распознанная подпись (или null). */
  text?: string | null;
  /** Единица из списка поля (как в ExtractFieldSpec.units) или null. */
  unit: string | null;
  confidence: Confidence;
}

export type ExtractResult = Record<string, ExtractedField>;

/** До ~4 МБ картинки (в base64 строка на треть длиннее). */
export const MAX_IMAGE_BASE64 = 5_600_000;

export type ParsedExtractRequest = { ok: true; value: ExtractRequest } | { ok: false; message: string };

export function parseExtractRequest(body: unknown): ParsedExtractRequest {
  if (typeof body !== 'object' || body === null) return { ok: false, message: 'Пустой запрос' };
  const b = body as Record<string, unknown>;

  if (typeof b.imageBase64 !== 'string' || b.imageBase64.length < 100) {
    return { ok: false, message: 'Нет фото' };
  }
  if (b.imageBase64.length > MAX_IMAGE_BASE64) {
    return { ok: false, message: 'Фото слишком большое. Попробуйте ещё раз — приложение сожмёт его.' };
  }
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(b.imageBase64.slice(0, 2000))) {
    return { ok: false, message: 'Фото в непонятном формате' };
  }
  const mimeType = b.mimeType === 'image/png' ? 'image/png' : b.mimeType === 'image/jpeg' ? 'image/jpeg' : null;
  if (!mimeType) return { ok: false, message: 'Нужен JPEG или PNG' };

  if (typeof b.calcId !== 'string' || !/^[a-z0-9-]{1,40}$/.test(b.calcId)) {
    return { ok: false, message: 'Неизвестный расчёт' };
  }
  const calcTitle = typeof b.calcTitle === 'string' ? b.calcTitle.trim().slice(0, 100) : '';

  if (!Array.isArray(b.fields) || b.fields.length === 0 || b.fields.length > 10) {
    return { ok: false, message: 'Не указаны поля расчёта' };
  }
  const fields: ExtractFieldSpec[] = [];
  for (const f of b.fields) {
    const x = f as Record<string, unknown>;
    const isText = x?.kind === 'text';
    const okKey = typeof x?.key === 'string' && /^[A-Za-z0-9_]{1,20}$/.test(x.key);
    const okLabel = typeof x?.label === 'string' && x.label.length <= 60;
    const okUnits =
      Array.isArray(x?.units) &&
      x.units.length <= 10 &&
      (isText || x.units.length > 0) &&
      x.units.every((u) => typeof u === 'string' && u.length > 0 && u.length <= 20);
    const okOptions =
      x?.options === undefined ||
      (isText &&
        Array.isArray(x.options) &&
        x.options.length > 0 &&
        x.options.length <= 20 &&
        x.options.every((o) => typeof o === 'string' && o.length > 0 && o.length <= 20));
    if (!okKey || !okLabel || !okUnits || !okOptions) {
      return { ok: false, message: 'Неправильное описание полей' };
    }
    const spec: ExtractFieldSpec = { key: x.key as string, label: x.label as string, units: x.units as string[] };
    if (isText) spec.kind = 'text';
    if (Array.isArray(x.options)) spec.options = x.options as string[];
    fields.push(spec);
  }

  return { ok: true, value: { imageBase64: b.imageBase64, mimeType, calcId: b.calcId, calcTitle, fields } };
}

/** Инструкция для Gemini. */
export function buildExtractPrompt(req: Pick<ExtractRequest, 'calcTitle' | 'fields'>): string {
  const list = req.fields
    .map((f) =>
      f.kind === 'text'
        ? `- "${f.key}": ${f.label}; это текст — верни его в "text" ровно как на фото${f.options ? ` (допустимо только одно из: ${f.options.join(', ')})` : ''}; value: null, unit: null`
        : `- "${f.key}": ${f.label}; допустимые единицы: ${f.units.join(', ')}`,
    )
    .join('\n');
  return [
    `На фото — эскиз, чертёж или условие задачи для расчёта «${req.calcTitle}».`,
    'Найди на фото значения этих полей:',
    list,
    '',
    'Правила:',
    '1. Для каждого поля верни key, value (число ровно как на фото, без пересчёта единиц), unit (единица как на фото, например м, мм, кН/м, тс/м, МПа, см⁴) и confidence.',
    '2. confidence: "high" — число и единица чётко видны и однозначно относятся к этому полю; "medium" — видно, но есть сомнение; "low" — неразборчиво или это догадка.',
    '3. Если значения поля на фото нет или его не разобрать — value: null, unit: null, confidence: "low". Ничего не придумывай, не вычисляй и не подставляй типичные значения.',
    '4. Десятичная запятая — это точка: «2,5» → 2.5. Пробелы внутри числа убери: «6 000» → 6000.',
    '5. Если нельзя однозначно понять, к какому полю относится число (например, одна нагрузка q без пометки «расчётная» или «нормативная»), — confidence: "low". Не выбирай поле наугад.',
    '6. Верни все перечисленные поля, и только их. Ответ — только JSON по схеме.',
  ].join('\n');
}

/** Схема ответа для Gemini (responseSchema). */
export const EXTRACT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    fields: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          key: { type: 'STRING' },
          value: { type: 'NUMBER', nullable: true },
          text: { type: 'STRING', nullable: true },
          unit: { type: 'STRING', nullable: true },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        },
        required: ['key', 'value', 'unit', 'confidence'],
      },
    },
  },
  required: ['fields'],
} as const;

/** Единица для сравнения: нижний регистр, без пробелов и точек, латиница → кириллица, ⁴ → 4. */
export function normalizeUnit(unit: string): string {
  let u = unit.toLowerCase().replace(/[\s.]/g, '');
  u = u
    .replace(/⁴/g, '4')
    .replace(/³/g, '3')
    .replace(/²/g, '2')
    .replace(/\^/g, '');
  const latin: [RegExp, string][] = [
    [/kgf/g, 'кгс'],
    [/tf/g, 'тс'],
    [/kn/g, 'кн'],
    [/mpa/g, 'мпа'],
    [/gpa/g, 'гпа'],
    [/kpa/g, 'кпа'],
    [/mm/g, 'мм'],
    [/cm/g, 'см'],
    [/n/g, 'н'],
    [/m/g, 'м'],
    [/pcs|шт/g, 'шт'],
  ];
  for (const [re, to] of latin) u = u.replace(re, to);
  // «т/м» в строительных задачах означает тонна-силы на метр.
  u = u.replace(/^т\/м$/, 'тс/м');
  return u;
}

/** Найти единицу поля, совпадающую с единицей с фото; нет — null. */
export function matchUnit(unit: string | null, allowed: readonly string[]): string | null {
  if (unit === null || unit.trim() === '') return null;
  const n = normalizeUnit(unit);
  return allowed.find((a) => normalizeUnit(a) === n) ?? null;
}

const LATIN_LOOKALIKE: Record<string, string> = { С: 'S', Т: 'T', Е: 'E', А: 'A', В: 'B', Н: 'H', К: 'K', М: 'M', О: 'O', Р: 'P', Х: 'X' };

/** Марка стали и т. п. для сравнения: верхний регистр, без пробелов, кириллические С/Т/Е… → латиница. */
export function normalizeOption(s: string): string {
  return s
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[СТЕАВНКМОРХ]/g, (c) => LATIN_LOOKALIKE[c] ?? c);
}

/** Текст с фото: без управляющих символов и «<>», до 40 знаков; со списком допустимых — только значение из списка. */
export function cleanExtractText(text: unknown, spec: ExtractFieldSpec): string | null {
  if (typeof text !== 'string') return null;
  const t = text
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  if (t === '') return null;
  if (!spec.options) return t;
  return spec.options.find((o) => normalizeOption(o) === normalizeOption(t)) ?? null;
}

/** Ответ модели → проверенный результат. Лишние поля отброшены, неизвестные единицы — пусто. */
export function parseExtractResponse(text: string, fields: readonly ExtractFieldSpec[]): ExtractResult | null {
  // Иногда модель всё же оборачивает JSON в ```json … ``` — снимаем обёртку.
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data: unknown;
  try {
    data = JSON.parse(cleaned);
  } catch {
    return null;
  }
  const items = (data as { fields?: unknown })?.fields;
  if (!Array.isArray(items)) return null;

  const result: ExtractResult = {};
  for (const spec of fields) {
    result[spec.key] = { value: null, unit: null, confidence: 'low' };
  }
  for (const raw of items) {
    const it = raw as Record<string, unknown>;
    const spec = fields.find((f) => f.key === it?.key);
    if (!spec) continue; // поле, о котором не спрашивали
    const confidence: Confidence =
      it.confidence === 'high' || it.confidence === 'medium' ? it.confidence : 'low';
    if (spec.kind === 'text') {
      const t = cleanExtractText(it.text ?? it.value, spec);
      result[spec.key] =
        t === null ? { value: null, text: null, unit: null, confidence: 'low' } : { value: null, text: t, unit: null, confidence };
      continue;
    }
    const value =
      typeof it.value === 'number' && Number.isFinite(it.value)
        ? it.value
        : typeof it.value === 'string' && /^-?\d+([.,]\d+)?$/.test(it.value.trim())
          ? Number(it.value.trim().replace(',', '.'))
          : null;
    const unit = typeof it.unit === 'string' ? matchUnit(it.unit, spec.units) : null;
    result[spec.key] = value === null ? { value: null, unit: null, confidence: 'low' } : { value, unit, confidence };
  }
  return result;
}

/** Запрос к Gemini: картинка + инструкция, ответ — JSON по схеме. */
export function buildExtractContents(req: ExtractRequest) {
  return [
    {
      role: 'user',
      parts: [{ inlineData: { mimeType: req.mimeType, data: req.imageBase64 } }, { text: buildExtractPrompt(req) }],
    },
  ];
}

export const EXTRACT_SYSTEM_PROMPT =
  'Ты извлекаешь исходные данные из фото строительных эскизов, условий задач и таблиц сортамента. Возвращаешь только JSON. Ничего не придумываешь: если не видно — пусто.';

export const EXTRACT_GENERATION_CONFIG = {
  responseMimeType: 'application/json',
  responseSchema: EXTRACT_RESPONSE_SCHEMA,
  temperature: 0,
};
