/**
 * Живая проверка «Объяснить с ИИ» (/api/explain) на настоящих индексе норм и Gemini.
 * Тратит 1 ответ Gemini (эмбеддинги — 0: пункты берутся по номерам). Не входит в npm test.
 * Запуск из папки server:  npm run test:explain-live
 */

import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { createHandler } from '../src/app.ts';
import { createCache } from '../src/cache.ts';
import { loadConfig } from '../src/config.ts';
import { clauseRefs, fragmentsForRefs, type ExplainRequest } from '../src/explain.ts';
import { callGemini } from '../src/gemini.ts';
import { loadNormsIndex } from '../src/norms-index.ts';
import { createRateLimiter } from '../src/rate-limit.ts';

const SP = 'СП РК EN 1993-1-1:2005/2011';
/** Как отправляет приложение: 406×178×74 UB, S275, L = 1,4 м, qEd = 800 кН/м (изгиб с учётом среза). */
const REQUEST: ExplainRequest = {
  role: 'student',
  group: 'Школа строительства · РПЗС',
  title: 'Стальная балка 406×178×74 UB, S275',
  verdict: 'ok',
  inputs: [
    { label: 'Пролёт L', value: '1,4 м' },
    { label: 'Расчётная нагрузка qEd (для прочности)', value: '800 кН/м' },
    { label: 'Допустимый прогиб L/…', value: 'L/250' },
  ],
  checks: [
    { title: 'Изгиб', status: 'ok', percent: 53, detail: 'MEd = 196,0 кН·м; M,Rd с учётом среза = 368,2 кН·м' },
    { title: 'Срез', status: 'ok', percent: 84, detail: 'VEd = 560,0 кН; Vpl,Rd = 664,4 кН' },
    { title: 'Прогиб', status: 'ok', percent: 2, detail: 'w = 0,11 мм; допустимый 5,60 мм' },
  ],
  steps: [
    { title: 'Класс сечения', text: 'ε = 0,924. Стенка: c/t = 37,94 → класс 1. Полка: c/t = 4,68 → класс 1. Сечение — класс 1.', ref: `${SP}, п. 5.5.2(6), (8), стр. 40` },
    { title: 'Срез', text: 'Av = 4184,4 мм². Vpl,Rd = 664,4 кН. VEd/Vpl,Rd = 0,84 ≤ 1,0', ref: `${SP}, п. 6.2.6(1)–(3), формулы (6.17), (6.18), стр. 51–52` },
    { title: 'Изгиб', text: 'Mc,Rd = 412,8 кН·м', ref: `${SP}, п. 6.2.5, формулы (6.12)–(6.14), стр. 51` },
    { title: 'Изгиб с учётом среза', text: '0,5·Vpl,Rd = 332,2 < VEd = 560,0 ≤ Vpl,Rd = 664,4 кН → ρ = 0,470; M,Rd = 368,2 кН·м. MEd/M,Rd = 0,53 ≤ 1,0', ref: `${SP}, п. 6.2.8(2), (3), (5), формулы (6.29), (6.30), стр. 55` },
  ],
  notes: ['Балка раскреплена от бокового выпучивания: потеря устойчивости плоской формы изгиба не проверяется.'],
};

const loaded = loadConfig(process.env);
if (!loaded.ok) throw new Error(loaded.errors.join('; '));
const index = loadNormsIndex();
if (!index) throw new Error('Нет индекса: npm run index:norms в корне проекта.');

const frags = fragmentsForRefs(index, clauseRefs(REQUEST.steps));
console.log(`Фрагменты по пунктам: ${frags.map((f) => f.clause).join(', ') || 'нет'}\n`);

const server = createServer(
  createHandler({ config: loaded.config, limiter: createRateLimiter(5, 20), cache: createCache(), callGemini, normsIndex: index, log: () => {} }),
);
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/explain`;
const res = await fetch(url, { method: 'POST', body: JSON.stringify(REQUEST) });
const body = (await res.json()) as { answer?: string; disclaimer?: string; sources?: { label: string }[]; error?: { code: string; message: string; numbers?: string[] } };
server.close();

console.log(`HTTP ${res.status}`);
if (body.error) console.log(`ОШИБКА ${body.error.code}: ${body.error.message}${body.error.numbers ? ` Числа: ${body.error.numbers.join(', ')}` : ''}`);
else {
  console.log(body.answer);
  console.log(`\n${body.disclaimer}`);
  console.log(`Источники: ${(body.sources ?? []).map((s) => s.label).join('; ') || 'нет'}`);
}
process.exitCode = res.ok ? 0 : 1;
