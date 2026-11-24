/**
 * Живая проверка поиска по нормам (RAG) на настоящих индексе и Gemini: 3 вопроса с ответом в документах
 * и 1 без ответа. Тратит 4 эмбеддинга и до 3 ответов Gemini из бесплатного лимита.
 * Не входит в обычный npm test. Запуск из папки server:  npm run test:rag-live
 * Нужен индекс: npm run index:norms в корне проекта.
 */

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { createHandler } from '../src/app.ts';
import { createCache } from '../src/cache.ts';
import { loadConfig } from '../src/config.ts';
import { callGemini } from '../src/gemini.ts';
import { loadNormsIndex, searchNorms } from '../src/norms-index.ts';
import { embedQuery, MIN_SCORE } from '../src/rag.ts';
import { createRateLimiter } from '../src/rate-limit.ts';

const CASES: { question: string; expect: RegExp | 'none' }[] = [
  { question: 'Как проверить центрально-растянутый элемент стальной конструкции?', expect: /^СП РК EN 1993-1-1/ },
  { question: 'Как определяется снеговая нагрузка на покрытие здания?', expect: /^СП РК EN 1991-1-3/ },
  { question: 'Как рассчитывают основания зданий по деформациям?', expect: /^(СН РК 5\.01-02|СП РК 5\.01-102)/ },
  { question: 'Сколько стоит кубометр бетона в Алматы?', expect: 'none' },
];

const loaded = loadConfig(process.env);
if (!loaded.ok) throw new Error(loaded.errors.join('; '));
const { config } = loaded;
const index = loadNormsIndex();
if (!index) throw new Error('Нет индекса: npm run index:norms в корне проекта.');
const embedModel = (process.env.GEMINI_EMBED_MODEL ?? '').trim();
if (!embedModel) throw new Error('Нет GEMINI_EMBED_MODEL в server/.env');

console.log(`Индекс: ${index.documents.length} документов, ${index.fragments.length} фрагментов; порог близости ${MIN_SCORE}\n`);

// Запоминаем вектор вопроса, чтобы показать близость найденных фрагментов без лишних запросов к Google.
const vectors = new Map<string, number[]>();
const handler = createHandler({
  config,
  limiter: createRateLimiter(20, 100),
  cache: createCache(),
  callGemini,
  normsIndex: index,
  embedQuery: async (q) => {
    const r = await embedQuery(config.apiKey, embedModel, index.dims, q);
    if (r.ok) vectors.set(q, r.vector);
    return r;
  },
  log: () => {},
});
const server = createServer(handler);
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/chat`;

let passed = 0;
for (const c of CASES) {
  const res = await fetch(url, { method: 'POST', body: JSON.stringify({ question: c.question, role: 'student', group: 'РПЗС', history: [] }) });
  const body = (await res.json()) as { answer?: string; sources?: { label: string; number: string }[]; error?: { message: string } };
  const v = vectors.get(c.question);
  const top = v ? searchNorms(index, v, 5, 0) : [];
  const sources = body.sources ?? [];
  const ok =
    res.ok &&
    (c.expect === 'none' ? sources.length === 0 : sources.some((s) => (c.expect as RegExp).test(s.number)));
  if (ok) passed++;
  console.log(`${ok ? '✓' : '✗'} ${c.question}`);
  console.log(`  близость: ${top.map((h) => `${h.score.toFixed(3)} ${h.fragment.number.split(':')[0]} п.${h.fragment.clause}`).join(' | ') || '—'}`);
  if (!res.ok) console.log(`  ОШИБКА ${res.status}: ${body.error?.message}`);
  else {
    console.log(`  источники: ${sources.map((s) => s.label).join('; ') || 'нет'}`);
    console.log(`  ответ: ${(body.answer ?? '').replace(/\s+/g, ' ').slice(0, 400)}`);
  }
  console.log('');
  await new Promise((r) => setTimeout(r, 2500));
}
server.close();
console.log(`Итого: ${passed} из ${CASES.length}`);
process.exitCode = passed === CASES.length ? 0 : 1;
