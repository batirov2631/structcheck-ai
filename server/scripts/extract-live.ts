/**
 * Живая проверка распознавания по фото на настоящем Gemini (тратит 3+ запроса из лимита!).
 * Не входит в обычный npm test. Запуск из папки server:  npm run test:extract-live
 *
 * Эскизы — test-fixtures/*.png (нарисованы в test-fixtures/sketches.html,
 * пересоздать: powershell -ExecutionPolicy Bypass -File scripts/make-sketches.ps1).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadConfig } from '../src/config.ts';
import {
  buildExtractContents,
  EXTRACT_GENERATION_CONFIG,
  EXTRACT_SYSTEM_PROMPT,
  parseExtractResponse,
  type ExtractFieldSpec,
  type ExtractRequest,
} from '../src/extract.ts';
import { callGemini } from '../src/gemini.ts';

// Те же поля и единицы, что отправляет приложение (mobile/src/calculators/beam.ts, concrete-slab.ts).
const BEAM: ExtractFieldSpec[] = [
  { key: 'q', label: 'Нагрузка q', units: ['кН/м', 'Н/м', 'кгс/м', 'тс/м'] },
  { key: 'L', label: 'Пролёт L', units: ['м', 'см', 'мм'] },
  { key: 'E', label: 'Модуль упругости E', units: ['МПа', 'Н/мм²', 'ГПа', 'кгс/см²', 'кПа'] },
  { key: 'I', label: 'Момент инерции сечения I', units: ['см⁴', 'мм⁴', 'м⁴'] },
];
const SLAB: ExtractFieldSpec[] = [
  { key: 'L', label: 'Длина L', units: ['м', 'см', 'мм'] },
  { key: 'B', label: 'Ширина B', units: ['м', 'см', 'мм'] },
  { key: 't', label: 'Толщина t', units: ['м', 'см', 'мм'] },
];

type Expected = Record<string, [number, string] | null>;

const CASES: { file: string; calcId: string; title: string; fields: ExtractFieldSpec[]; expected: Expected }[] = [
  {
    file: 'beam1.png',
    calcId: 'beam-udl',
    title: 'Балка: момент, поперечная сила, прогиб',
    fields: BEAM,
    expected: { q: [10, 'кН/м'], L: [6, 'м'], E: null, I: null },
  },
  {
    file: 'beam2.png',
    calcId: 'beam-udl',
    title: 'Балка: момент, поперечная сила, прогиб',
    fields: BEAM,
    expected: { q: [1, 'тс/м'], L: [6000, 'мм'], E: null, I: null },
  },
  {
    file: 'slab.png',
    calcId: 'concrete-slab',
    title: 'Объём бетона: плита',
    fields: SLAB,
    expected: { L: [6, 'м'], B: [4, 'м'], t: [200, 'мм'] },
  },
];

const loaded = loadConfig(process.env);
if (!loaded.ok || loaded.config.apiKey === '') {
  console.error('Нужен server/.env с GEMINI_API_KEY и GEMINI_MODEL.');
  process.exit(1);
}
const { config } = loaded;

let failures = 0;
for (const c of CASES) {
  const imageBase64 = readFileSync(join(import.meta.dirname, '..', 'test-fixtures', c.file)).toString('base64');
  const req: ExtractRequest = { imageBase64, mimeType: 'image/png', calcId: c.calcId, calcTitle: c.title, fields: c.fields };
  const base = {
    apiKey: config.apiKey,
    systemPrompt: EXTRACT_SYSTEM_PROMPT,
    contents: buildExtractContents(req),
    generationConfig: EXTRACT_GENERATION_CONFIG,
  };

  let model = config.model;
  let result = await callGemini({ ...base, model, timeoutMs: 25_000 });
  if (!result.ok && config.fallbackModel) {
    console.log(`  ${c.file}: основная модель — ${result.code}, пробую запасную ${config.fallbackModel}`);
    model = config.fallbackModel;
    result = await callGemini({ ...base, model, timeoutMs: 40_000 });
  }
  if (!result.ok) {
    console.log(`✖ ${c.file}: ошибка Gemini ${result.code}`);
    failures++;
    continue;
  }

  const parsed = parseExtractResponse(result.text, c.fields);
  if (!parsed) {
    console.log(`✖ ${c.file}: ответ не JSON по схеме:\n${result.text.slice(0, 300)}`);
    failures++;
    continue;
  }

  const problems: string[] = [];
  for (const [key, exp] of Object.entries(c.expected)) {
    const got = parsed[key];
    if (exp === null) {
      if (got.value !== null) problems.push(`${key}: ожидалось пусто, получено ${got.value} ${got.unit ?? ''}`);
    } else if (got.value !== exp[0] || got.unit !== exp[1]) {
      problems.push(`${key}: ожидалось ${exp[0]} ${exp[1]}, получено ${got.value} ${got.unit ?? '(без единицы)'} [${got.confidence}]`);
    } else if (got.confidence === 'low') {
      problems.push(`${key}: значение верное, но уверенность low — приложение оставит поле пустым`);
    }
  }
  console.log(`${problems.length ? '✖' : '✓'} ${c.file} (модель ${model}): ${JSON.stringify(parsed)}`);
  for (const p of problems) console.log(`    ${p}`);
  if (problems.length) failures++;
}

console.log(failures === 0 ? '\nВсе эскизы распознаны правильно.' : `\nОшибок: ${failures} из ${CASES.length}.`);
process.exit(failures === 0 ? 0 : 1);
