/**
 * Проверка качества ИИ-чата: прогоняет вопросы из scripts/quality-questions.txt через /api/chat
 * (тот же код сервера, настоящие индекс норм и Gemini) и сохраняет таблицу CSV:
 * вопрос, ответ, источники, «не нашёл» да/нет. Колонки «Оценка» и «Комментарий» автор заполняет сам:
 * верно / частично / неверно / выдумал.
 *
 * Запуск из папки server:  npm run test:quality
 * Продолжить с вопроса 12 (после дневного лимита):  npm run test:quality -- --from 12
 * Тратит по 1 эмбеддингу и 1 ответу Gemini на вопрос из бесплатного лимита. npm run dev для него не нужен.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createHandler } from '../src/app.ts';
import { createCache } from '../src/cache.ts';
import { loadConfig } from '../src/config.ts';
import { callGemini } from '../src/gemini.ts';
import { loadNormsIndex } from '../src/norms-index.ts';
import { parseQuestions, toCsv, type QualityRow } from '../src/quality.ts';
import { embedQuery } from '../src/rag.ts';
import { createRateLimiter } from '../src/rate-limit.ts';

const here = dirname(fileURLToPath(import.meta.url));
const QUESTIONS_FILE = join(here, 'quality-questions.txt');
const OUT_DIR = resolve(here, '..', 'data', 'quality');

/** Пауза между вопросами: бесплатный тариф Gemini пускает немного запросов в минуту. */
const PAUSE_MS = 7_000;
/** Gemini перегружен — ждём и пробуем этот вопрос ещё раз (один раз). */
const OVERLOAD_WAIT_MS = 60_000;
/** После этих ошибок дальше спрашивать бессмысленно: лимит на сегодня или неверные настройки. */
const STOP_CODES = new Set(['GOOGLE_LIMIT', 'EMBED_LIMIT', 'BAD_KEY', 'BAD_MODEL', 'NO_KEY', 'NO_SEARCH']);

const fromArg = process.argv.indexOf('--from');
const from = fromArg >= 0 ? Number(process.argv[fromArg + 1]) : 1;
if (!Number.isInteger(from) || from < 1) throw new Error('--from: номер вопроса, например --from 12');

const loaded = loadConfig(process.env);
if (!loaded.ok) throw new Error(loaded.errors.join('; '));
const { config } = loaded;
const index = loadNormsIndex();
if (!index) throw new Error('Нет индекса норм: npm run index:norms в корне проекта.');
const embedModel = (process.env.GEMINI_EMBED_MODEL ?? '').trim();
if (!embedModel) throw new Error('Нет GEMINI_EMBED_MODEL в server/.env');

const questions = parseQuestions(readFileSync(QUESTIONS_FILE, 'utf8'));
if (questions.length === 0) throw new Error(`В ${QUESTIONS_FILE} нет вопросов.`);

const server = createServer(
  createHandler({
    config,
    limiter: createRateLimiter(100, 1000),
    cache: createCache(),
    callGemini,
    normsIndex: index,
    embedQuery: (q) => embedQuery(config.apiKey, embedModel, index.dims, q),
    log: () => {},
  }),
);
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/chat`;

type ChatBody = { answer?: string; model?: string; sources?: { label: string }[]; error?: { code?: string; message?: string } };

async function ask(question: string): Promise<{ status: number; body: ChatBody }> {
  const res = await fetch(url, {
    method: 'POST',
    body: JSON.stringify({ question, role: 'student', group: 'РПЗС', history: [] }),
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as ChatBody };
}

const stamp = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Almaty' }).replace(/[: ]/g, '-').slice(0, 16);
mkdirSync(OUT_DIR, { recursive: true });
const outFile = join(OUT_DIR, `quality-${stamp}${from > 1 ? `-from-${from}` : ''}.csv`);

console.log(`Индекс: ${index.documents.length} документов, ${index.fragments.length} фрагментов. Вопросов: ${questions.length}, начинаем с ${from}.\n`);

const rows: QualityRow[] = [];
let stopped: string | null = null;
for (let i = from - 1; i < questions.length; i++) {
  const n = i + 1;
  const question = questions[i];
  if (stopped) {
    rows.push({ n, question, answer: '', sources: [], error: `не задан: ${stopped}`, model: '' });
    continue;
  }
  process.stdout.write(`${n}/${questions.length} ${question} … `);
  let r = await ask(question);
  if (r.body.error?.code === 'OVERLOADED' || r.body.error?.code === 'TIMEOUT') {
    process.stdout.write('Gemini занят, жду минуту … ');
    await new Promise((res) => setTimeout(res, OVERLOAD_WAIT_MS));
    r = await ask(question);
  }
  const err = r.status === 200 ? '' : (r.body.error?.message ?? `ошибка ${r.status}`);
  rows.push({
    n,
    question,
    answer: r.body.answer ?? '',
    sources: (r.body.sources ?? []).map((s) => s.label),
    error: err,
    model: r.body.model ?? '',
  });
  console.log(err ? `ОШИБКА: ${err}` : `${(r.body.sources ?? []).length} источн.`);
  if (err && STOP_CODES.has(r.body.error?.code ?? '')) {
    stopped = `${err} Продолжить: npm run test:quality -- --from ${n}`;
    console.log(`\nОстанавливаюсь. ${stopped}\n`);
  }
  // Сохраняем после каждого вопроса: если окно закроют, готовая часть таблицы останется.
  writeFileSync(outFile, toCsv(rows));
  if (!stopped && i < questions.length - 1) await new Promise((res) => setTimeout(res, PAUSE_MS));
}
writeFileSync(outFile, toCsv(rows));
server.close();

const answered = rows.filter((r) => !r.error).length;
console.log(`\nГотово: ${answered} из ${rows.length} с ответом. Таблица: ${outFile}`);
console.log('Откройте в Excel и заполните колонку «Оценка»: верно / частично / неверно / выдумал.');
