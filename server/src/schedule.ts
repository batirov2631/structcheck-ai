/**
 * Импорт расписания с помощью ИИ (2026-12-16): фото/скриншот или вставленный текст → список пар.
 * Gemini возвращает строго JSON; код проверяет каждое поле (формат ЧЧ:ММ, день 1–6, тип, неделя).
 * Онлайн-пара — поле online (2026-12-16); тип «Лекция» по умолчанию для онлайн-пары ставит приложение, не ИИ.
 * Не видно или непонятно — null («не распознано» в приложении), ничего не придумывать.
 * Фото и текст нигде не сохраняются, не кэшируются и не пишутся в лог. Чистые функции — их проверяют тесты.
 */

import { MAX_IMAGE_BASE64 } from './extract.ts';

/** Текст расписания — до 8000 знаков (неделя пар с запасом). */
export const MAX_SCHEDULE_TEXT = 8000;
/** Больше пар не принимаем: 6 дней × 8 пар × чётная/нечётная с запасом. */
export const MAX_LESSONS = 60;
/** Предмет, аудитория, преподаватель — до 100 знаков. */
export const MAX_FIELD = 100;

export type ScheduleRequest =
  | { kind: 'image'; imageBase64: string; mimeType: 'image/jpeg' | 'image/png' }
  | { kind: 'text'; text: string };

export type LessonType = 'lecture' | 'practice' | 'lab';
export type WeekKind = 'all' | 'even' | 'odd';

/** Пара, как её вернул сервер. null — не распознано. День: 1 — понедельник … 6 — суббота. */
export interface ImportedLesson {
  day: number | null;
  start: string | null;
  end: string | null;
  subject: string | null;
  type: LessonType | null;
  room: string | null;
  teacher: string | null;
  week: WeekKind | null;
  /** Онлайн-занятие: true — есть пометка (онлайн, дистант, ДОТ, Zoom, Teams, ссылка), false — явно очно, null — неясно. */
  online: boolean | null;
}

export type ParsedScheduleRequest = { ok: true; value: ScheduleRequest } | { ok: false; message: string };

export function parseScheduleRequest(body: unknown): ParsedScheduleRequest {
  if (typeof body !== 'object' || body === null) return { ok: false, message: 'Пустой запрос' };
  const b = body as Record<string, unknown>;
  if (typeof b.text === 'string' && b.imageBase64 === undefined) {
    const text = b.text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
    if (text.length < 10) return { ok: false, message: 'Вставьте текст расписания' };
    if (text.length > MAX_SCHEDULE_TEXT) {
      return { ok: false, message: `Текст слишком длинный: до ${MAX_SCHEDULE_TEXT} знаков. Вставьте одну неделю.` };
    }
    return { ok: true, value: { kind: 'text', text } };
  }
  if (typeof b.imageBase64 !== 'string' || b.imageBase64.length < 100) return { ok: false, message: 'Нет фото или текста' };
  if (b.imageBase64.length > MAX_IMAGE_BASE64) {
    return { ok: false, message: 'Фото слишком большое. Попробуйте ещё раз — приложение сожмёт его.' };
  }
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(b.imageBase64.slice(0, 2000))) return { ok: false, message: 'Фото в непонятном формате' };
  const mimeType = b.mimeType === 'image/png' ? 'image/png' : b.mimeType === 'image/jpeg' ? 'image/jpeg' : null;
  if (!mimeType) return { ok: false, message: 'Нужен JPEG или PNG' };
  return { ok: true, value: { kind: 'image', imageBase64: b.imageBase64, mimeType } };
}

export const SCHEDULE_SYSTEM_PROMPT =
  'Ты переносишь расписание занятий вуза в JSON. Возвращаешь только JSON. Ничего не придумываешь: если не видно или непонятно — null.';

export function buildSchedulePrompt(kind: ScheduleRequest['kind']): string {
  return [
    kind === 'image'
      ? 'На изображении — расписание занятий (фото или скриншот).'
      : 'Ниже — текст расписания занятий, скопированный пользователем.',
    'Перенеси каждую пару в массив "lessons". Поля пары:',
    '- "day": день недели числом: 1 — понедельник, 2 — вторник, 3 — среда, 4 — четверг, 5 — пятница, 6 — суббота;',
    '- "start", "end": начало и конец пары в формате ЧЧ:ММ (24 часа), например "08:30", "09:50";',
    '- "subject": название предмета, как написано;',
    '- "type": "lecture" — лекция (лек., Л), "practice" — практика или семинар (пр., сем., П), "lab" — лабораторная (лаб., ЛР);',
    '- "room": аудитория, как написано; "teacher": преподаватель, как написано;',
    '- "week": "even" — только чётные недели (чётн., знаменатель), "odd" — только нечётные (нечётн., числитель), "all" — каждую неделю, если это явно видно;',
    '- "online": true — занятие онлайн (пометки «онлайн», «online», «дистант», «дистанционно», «ДОТ», Zoom, Teams, Meet, ссылка вместо аудитории), false — если явно указана обычная аудитория, null — если неясно.',
    '',
    'Правила:',
    '1. Ничего не придумывай. Если поле не видно, неразборчиво или его нет — null. Не подставляй типичное время, аудиторию или тип.',
    '2. Если у пары нет пометки о чётности недели — "week": null.',
    '2а. У онлайн-пары тип бери только из пометки (лек., пр., лаб.); нет пометки — "type": null. Ссылку на Zoom или Teams в "room" не пиши — "room": null.',
    '3. Если указан только номер пары без времени — "start": null, "end": null.',
    '4. Одна пара — один элемент. Если в одной клетке две пары (например, чётная и нечётная) — два элемента.',
    '5. Воскресенье и строки без предмета пропусти. Заголовки и даты не нужны.',
    '6. Ответ — только JSON по схеме.',
  ].join('\n');
}

export const SCHEDULE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    lessons: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          day: { type: 'INTEGER', nullable: true },
          start: { type: 'STRING', nullable: true },
          end: { type: 'STRING', nullable: true },
          subject: { type: 'STRING', nullable: true },
          type: { type: 'STRING', nullable: true, enum: ['lecture', 'practice', 'lab'] },
          room: { type: 'STRING', nullable: true },
          teacher: { type: 'STRING', nullable: true },
          week: { type: 'STRING', nullable: true, enum: ['all', 'even', 'odd'] },
          online: { type: 'BOOLEAN', nullable: true },
        },
        required: ['day', 'start', 'end', 'subject', 'type', 'room', 'teacher', 'week', 'online'],
      },
    },
  },
  required: ['lessons'],
} as const;

export const SCHEDULE_GENERATION_CONFIG = {
  responseMimeType: 'application/json',
  responseSchema: SCHEDULE_RESPONSE_SCHEMA,
  temperature: 0,
  maxOutputTokens: 8192,
};

export function buildScheduleContents(req: ScheduleRequest) {
  const prompt = buildSchedulePrompt(req.kind);
  return [
    {
      role: 'user',
      parts:
        req.kind === 'image'
          ? [{ inlineData: { mimeType: req.mimeType, data: req.imageBase64 } }, { text: prompt }]
          : [{ text: `${prompt}\n\nТекст расписания:\n"""\n${req.text}\n"""` }],
    },
  ];
}

// ---- проверка ответа кодом ----

/** «8:30» / «08:30» → «08:30»; другое (8.30, 25:00, 08:75) — null. */
export function cleanTime(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(v);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

/** День 1–6 (пн–сб); другое — null. */
export function cleanDay(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 6 ? v : null;
}

/** Текст поля: без управляющих символов и «<>», до 100 знаков; пусто — null. */
export function cleanText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_FIELD).trim();
  return t === '' || /^(null|не распознано|—|-|\?)$/i.test(t) ? null : t;
}

function cleanEnum<T extends string>(v: unknown, allowed: readonly T[]): T | null {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/** Одна пара из ответа модели → проверенная пара (неверное — null). Пустая запись → null. */
export function cleanLesson(raw: unknown): ImportedLesson | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  let start = cleanTime(r.start);
  let end = cleanTime(r.end);
  // Конец не позже начала — какое-то из времён распознано неверно: оба «не распознано».
  if (start !== null && end !== null && toMin(end) <= toMin(start)) {
    start = null;
    end = null;
  }
  const lesson: ImportedLesson = {
    day: cleanDay(r.day),
    start,
    end,
    subject: cleanText(r.subject),
    type: cleanEnum(r.type, ['lecture', 'practice', 'lab'] as const),
    room: cleanText(r.room),
    teacher: cleanText(r.teacher),
    week: cleanEnum(r.week, ['all', 'even', 'odd'] as const),
    online: typeof r.online === 'boolean' ? r.online : null,
  };
  // Без предмета и без времени — это не пара (мусор или заголовок).
  if (lesson.subject === null && lesson.start === null && lesson.end === null) return null;
  return lesson;
}

/** Ответ модели → список пар; не JSON или нет массива — null. */
export function parseScheduleResponse(text: string): ImportedLesson[] | null {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data: unknown;
  try {
    data = JSON.parse(cleaned);
  } catch {
    return null;
  }
  const list = (data as { lessons?: unknown } | null)?.lessons;
  if (!Array.isArray(list)) return null;
  const lessons: ImportedLesson[] = [];
  for (const item of list) {
    const l = cleanLesson(item);
    if (l) lessons.push(l);
    if (lessons.length >= MAX_LESSONS) break;
  }
  return lessons;
}
