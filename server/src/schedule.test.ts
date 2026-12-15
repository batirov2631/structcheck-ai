// Импорт расписания: проверка ответа модели кодом и HTTP с поддельным Gemini. Настоящих запросов к Google нет.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';

import { createHandler } from './app.ts';
import { createCache } from './cache.ts';
import type { Config } from './config.ts';
import type { GeminiRequest, GeminiResult } from './gemini.ts';
import { createRateLimiter } from './rate-limit.ts';
import {
  buildScheduleContents,
  cleanDay,
  cleanLesson,
  cleanTime,
  MAX_LESSONS,
  MAX_SCHEDULE_TEXT,
  parseScheduleRequest,
  parseScheduleResponse,
} from './schedule.ts';

const FULL = { day: 1, start: '08:30', end: '09:50', subject: 'Строительная механика', type: 'lecture', room: '305', teacher: 'Преподаватель А.', week: 'all', online: false };

describe('расписание: проверка ответа модели кодом', () => {
  it('время — только ЧЧ:ММ в пределах суток; «8:30» → «08:30»', () => {
    assert.equal(cleanTime('08:30'), '08:30');
    assert.equal(cleanTime('8:30'), '08:30');
    for (const bad of ['8.30', '25:00', '08:75', '0830', '', 'утро', null, 830]) assert.equal(cleanTime(bad), null, String(bad));
  });

  it('день — только 1–6 (пн–сб)', () => {
    assert.equal(cleanDay(1), 1);
    assert.equal(cleanDay(6), 6);
    for (const bad of [0, 7, 1.5, '1', null]) assert.equal(cleanDay(bad), null, String(bad));
  });

  it('полная пара проходит без изменений', () => {
    assert.deepEqual(cleanLesson(FULL), FULL);
  });

  it('неверные значения → null («не распознано»), остальное сохраняется', () => {
    const l = cleanLesson({ ...FULL, day: 7, start: '8.30', type: 'семинар', week: 'числитель', room: '  ', teacher: 'не распознано', online: 'да' });
    assert.deepEqual(l, { ...FULL, day: null, start: null, type: null, week: null, room: null, teacher: null, online: null });
  });

  it('конец не позже начала — оба времени «не распознано»', () => {
    const l = cleanLesson({ ...FULL, start: '10:00', end: '09:50' });
    assert.equal(l?.start, null);
    assert.equal(l?.end, null);
  });

  it('пустые и отсутствующие поля → null; лишние поля отбрасываются; длинный текст обрезается до 100', () => {
    const l = cleanLesson({ subject: 'Х'.repeat(300), extra: 'лишнее' });
    assert.deepEqual(Object.keys(l ?? {}).sort(), ['day', 'end', 'online', 'room', 'start', 'subject', 'teacher', 'type', 'week']);
    assert.equal(l?.online, null);
    assert.equal(l?.subject?.length, 100);
    assert.equal(l?.day, null);
  });

  it('онлайн-пара: online true/false/null; тип от ИИ не подставляется кодом сервера', () => {
    assert.equal(cleanLesson({ ...FULL, online: true, type: 'practice' })?.type, 'practice');
    const noType = cleanLesson({ ...FULL, online: true, type: null, room: null });
    assert.equal(noType?.online, true);
    assert.equal(noType?.type, null); // «Лекция» по умолчанию ставит приложение
    assert.equal(noType?.room, null);
    assert.equal(cleanLesson({ ...FULL, online: false })?.online, false);
    assert.equal(cleanLesson({ ...FULL, online: 1 })?.online, null);
  });

  it('запись без предмета и времени — не пара, отбрасывается', () => {
    assert.equal(cleanLesson({ day: 2, room: '101' }), null);
    assert.equal(cleanLesson('мусор'), null);
  });

  it('разбор ответа: JSON в ```json```, мусор → null, не больше 60 пар', () => {
    assert.deepEqual(parseScheduleResponse('```json\n{"lessons":[' + JSON.stringify(FULL) + ']}\n```'), [FULL]);
    assert.equal(parseScheduleResponse('не JSON'), null);
    assert.equal(parseScheduleResponse('{"pairs":[]}'), null);
    const many = JSON.stringify({ lessons: Array.from({ length: 80 }, () => FULL) });
    assert.equal(parseScheduleResponse(many)?.length, MAX_LESSONS);
  });

  it('запрос: фото или текст; пустой, длинный, не JPEG/PNG — ошибка', () => {
    assert.equal(parseScheduleRequest({ text: 'Пн 08:30 Механика ауд. 305' }).ok, true);
    assert.equal(parseScheduleRequest({ text: 'кор' }).ok, false);
    assert.equal(parseScheduleRequest({ text: 'х'.repeat(MAX_SCHEDULE_TEXT + 1) }).ok, false);
    assert.equal(parseScheduleRequest({ imageBase64: 'A'.repeat(200), mimeType: 'image/png' }).ok, true);
    assert.equal(parseScheduleRequest({ imageBase64: 'A'.repeat(200), mimeType: 'image/gif' }).ok, false);
    assert.equal(parseScheduleRequest({}).ok, false);
  });

  it('текст уходит модели внутри инструкции; фото — картинкой', () => {
    const text = buildScheduleContents({ kind: 'text', text: 'Пн 08:30 Механика' });
    assert.match(JSON.stringify(text), /Пн 08:30 Механика/);
    const image = buildScheduleContents({ kind: 'image', imageBase64: 'AAAA', mimeType: 'image/png' });
    assert.equal((image[0].parts[0] as { inlineData: { mimeType: string } }).inlineData.mimeType, 'image/png');
  });
});

async function withServer(
  opts: { answer: GeminiResult; config?: Partial<Config>; perMinute?: number; photoPerMinute?: number },
  run: (url: string, gemini: GeminiRequest[], logs: string[]) => Promise<void>,
) {
  const gemini: GeminiRequest[] = [];
  const logs: string[] = [];
  const config: Config = { apiKey: 'KEY', model: 'm', fallbackModel: '', port: 0, perMinute: 100, perDay: 1000, ...opts.config };
  const s = createServer(
    createHandler({
      config,
      limiter: createRateLimiter(opts.perMinute ?? 100, 1000),
      photoLimiter: createRateLimiter(opts.photoPerMinute ?? 100, 1000),
      cache: createCache(),
      callGemini: async (req) => {
        gemini.push(req);
        return opts.answer;
      },
      overloadPauseMs: 0,
      log: (line) => logs.push(line),
    }),
  );
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  try {
    await run(`http://127.0.0.1:${(s.address() as AddressInfo).port}`, gemini, logs);
  } finally {
    await new Promise<void>((r) => s.close(() => r()));
  }
}

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${url}/api/schedule`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

const PHOTO = { imageBase64: 'A'.repeat(200), mimeType: 'image/jpeg' };
const TEXT = { text: 'Понедельник 08:30–09:50 Строительная механика, лекция, ауд. 305' };
const answer = (lessons: unknown[]): GeminiResult => ({ ok: true, text: JSON.stringify({ lessons }) });

describe('HTTP: /api/schedule (Gemini подменён)', () => {
  it('фото → проверенные пары; неверное время и день — null', async () => {
    await withServer({ answer: answer([FULL, { ...FULL, day: 0, start: '25:00' }]) }, async (url, gemini) => {
      const res = await post(url, PHOTO);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { lessons: { day: number | null; start: string | null }[] };
      assert.deepEqual(body.lessons[0], FULL);
      assert.equal(body.lessons[1].day, null);
      assert.equal(body.lessons[1].start, null);
      assert.equal(gemini.length, 1);
      assert.equal(gemini[0].generationConfig?.responseMimeType, 'application/json');
    });
  });

  it('текст → пары; фото-лимит на текст не тратится', async () => {
    await withServer({ answer: answer([FULL]), photoPerMinute: 1 }, async (url) => {
      assert.equal((await post(url, TEXT)).status, 200);
      assert.equal((await post(url, TEXT)).status, 200);
      assert.equal((await post(url, PHOTO)).status, 200);
      assert.equal((await post(url, PHOTO)).status, 429);
    });
  });

  it('ни одной пары → 422 NOTHING_FOUND; не JSON → 422 UNREADABLE', async () => {
    await withServer({ answer: answer([]) }, async (url) => {
      const res = await post(url, TEXT);
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { error: { code: string } }).error.code, 'NOTHING_FOUND');
    });
    await withServer({ answer: { ok: true, text: 'Вот расписание: …' } }, async (url) => {
      assert.equal(((await (await post(url, PHOTO)).json()) as { error: { code: string } }).error.code, 'UNREADABLE');
    });
  });

  it('код доступа: без кода — 401, Gemini не вызывается', async () => {
    await withServer({ answer: answer([FULL]), config: { accessCode: 'c0de' } }, async (url, gemini) => {
      assert.equal((await post(url, TEXT)).status, 401);
      assert.equal(gemini.length, 0);
      assert.equal((await post(url, TEXT, { 'X-Access-Code': 'c0de' })).status, 200);
    });
  });

  it('общий лимит запросов: 1 в минуту — второй импорт → 429', async () => {
    await withServer({ answer: answer([FULL]), perMinute: 1 }, async (url) => {
      assert.equal((await post(url, TEXT)).status, 200);
      assert.equal((await post(url, TEXT)).status, 429);
    });
  });

  it('плохой запрос → 400; ошибка Gemini → понятное сообщение', async () => {
    await withServer({ answer: { ok: false, code: 'BAD_KEY' } }, async (url) => {
      assert.equal((await post(url, { text: 'х' })).status, 400);
      assert.equal((await post(url, TEXT)).status, 502);
    });
  });

  it('текст расписания, фото и ключ не попадают в лог; ответ не кэшируется', async () => {
    await withServer({ answer: answer([FULL]) }, async (url, gemini, logs) => {
      await post(url, TEXT);
      await post(url, TEXT);
      assert.equal(gemini.length, 2);
      const all = logs.join('\n');
      assert.ok(!all.includes('Строительная механика'));
      assert.ok(!all.includes('AAAA'));
      assert.ok(!all.includes('KEY'));
      assert.match(all, /POST \/api\/schedule #\d+ → 200/);
    });
  });
});
