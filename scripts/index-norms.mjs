/**
 * Индекс норм для ИИ («Кратко о документе», «Спросить ИИ про этот документ»).
 * Запуск в корне проекта: npm run index:norms            — всё: текст → фрагменты → эмбеддинги
 *                         npm run index:norms -- --no-embed — только текст и фрагменты (без Gemini)
 *
 * 1. Текст: docx/doc — через Word (scripts/extract-text.ps1), pdf — pdfjs-dist (только русские страницы),
 *    txt — как есть. Кэш: norms-source/text/. Список файлов — scripts/norms-sources.json.
 * 2. Фрагменты по пунктам (scripts/norms-index-lib.mjs).
 * 3. Эмбеддинги Gemini: модель и ключ — из server/.env (GEMINI_EMBED_MODEL, GEMINI_API_KEY), в коде их нет.
 *    Кэш по тексту фрагмента: повторный запуск досчитывает только новое; при лимите Google — пауза и повтор.
 * Результат: server/data/norms-index/ (index.json + vectors.f32). В git не попадает: там полные тексты норм.
 */

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { cleanText, documentEmbeddingText, isRussianPage, normalize, splitFragments } from './norms-index-lib.mjs';
import { extractPdfText } from './pdf-text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = JSON.parse(readFileSync(join(ROOT, 'scripts', 'norms-sources.json'), 'utf8'));
const CATALOG = JSON.parse(readFileSync(join(ROOT, 'mobile', 'src', 'data', 'norms', 'egfntd-catalog.json'), 'utf8'));
const SRC_DIR = join(ROOT, 'norms-source', 'egfntd');
const TEXT_DIR = join(ROOT, 'norms-source', 'text');
const OUT_DIR = join(ROOT, 'server', 'data', 'norms-index');
const DIMS = 768;
const BATCH = 50;
const NO_EMBED = process.argv.includes('--no-embed');

const sha = (s) => createHash('sha1').update(s).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** server/.env → объект (ключ никуда не печатаем). */
function readEnv() {
  const path = join(ROOT, 'server', '.env');
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

// ---- 1. текст ----

function textPath(docId, part, i) {
  return join(TEXT_DIR, `${docId}__${part}${i ? `-${i}` : ''}.txt`);
}

async function extractAll(jobs) {
  mkdirSync(TEXT_DIR, { recursive: true });
  const wordJobs = jobs.filter((j) => /\.(docx?|rtf)$/i.test(j.src) && !existsSync(j.dst));
  if (wordJobs.length) {
    console.log(`Word: ${wordJobs.length} файлов docx…`);
    const jobsFile = join(TEXT_DIR, '_word-jobs.json');
    writeFileSync(jobsFile, JSON.stringify(wordJobs.map((j) => ({ src: j.src, dst: j.dst }))));
    const out = execFileSync(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(ROOT, 'scripts', 'extract-text.ps1'), jobsFile],
      { encoding: 'utf8', timeout: 20 * 60_000 },
    );
    for (const line of out.split(/\r?\n/).filter((l) => l.startsWith('error'))) console.log('  ' + line);
  }
  for (const j of jobs) {
    if (existsSync(j.dst)) continue;
    // Word не открыл docx («файл повреждён») — берём pdf того же документа из той же папки.
    if (/\.docx?$/i.test(j.src)) {
      const pdf = j.src.replace(/\.docx?$/i, '.pdf');
      if (!existsSync(pdf)) continue;
      console.log(`  ${j.label}: docx не открылся, беру pdf`);
      j.src = pdf;
    }
    if (/\.pdf$/i.test(j.src)) {
      let text;
      try {
        ({ text } = await extractPdfText(j.src));
      } catch (e) {
        console.log(`  ✗ ${j.label}: PDF не открывается (${e.message}) — пропущен`);
        continue;
      }
      // Оставляем маркеры всех страниц (номер страницы PDF), но текст — только русских.
      const pages = text.split('\f').slice(1).map((t) => (isRussianPage(t) ? t : ''));
      writeFileSync(j.dst, pages.map((t) => `\f${t}`).join('\n'));
      console.log(`  pdf: ${j.label} — русских страниц ${pages.filter(Boolean).length} из ${pages.length}`);
    } else if (/\.txt$/i.test(j.src)) {
      writeFileSync(j.dst, readFileSync(j.src, 'utf8'));
    }
  }
}

// ---- 3. эмбеддинги ----

async function embedBatch(texts, env) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_EMBED_MODEL)}:batchEmbedContents`;
  const body = {
    requests: texts.map((text) => ({
      model: `models/${env.GEMINI_EMBED_MODEL}`,
      content: { parts: [{ text }] },
      outputDimensionality: DIMS,
    })),
  };
  for (let attempt = 1; attempt <= 12; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = await res.json();
      return data.embeddings.map((e) => normalize(e.values));
    }
    const msg = (await res.text()).slice(0, 300);
    if (res.status === 429 || res.status === 503) {
      if (/per day|PerDay/i.test(msg)) throw new Error('Дневной лимит Google исчерпан — запустите скрипт завтра, он продолжит с того же места.');
      console.log(`  лимит Google (${res.status}), жду минуту… (попытка ${attempt})`);
      await sleep(65_000);
      continue;
    }
    throw new Error(`Gemini ответил ${res.status}: ${msg}`);
  }
  throw new Error('Google долго не отвечает — попробуйте позже.');
}

async function main() {
  const jobs = [];
  for (const d of SOURCES.documents) {
    const doc = CATALOG.documents.find((x) => x.number === d.number);
    if (!doc) throw new Error(`Нет в каталоге: ${d.number}`);
    d.files.forEach((f, i) => {
      jobs.push({ docId: doc.id, number: d.number, title: doc.title, part: f.part, edition: f.edition ?? null, label: `${d.number} (${f.part})`, src: join(SRC_DIR, f.path), dst: textPath(doc.id, f.part, d.files.filter((x) => x.part === f.part).length > 1 ? i : 0) });
    });
  }
  for (const j of jobs) if (!existsSync(j.src)) throw new Error(`Нет файла: ${j.src}`);

  console.log(`1. Текст (${jobs.length} файлов)`);
  await extractAll(jobs);

  console.log('2. Фрагменты');
  const fragments = [];
  const report = [];
  for (const j of jobs) {
    if (!existsSync(j.dst)) {
      report.push({ label: j.label, chars: 0, letters: 0, fragments: 0 });
      continue;
    }
    const raw = readFileSync(j.dst, 'utf8');
    const text = cleanText(raw, j.number);
    const letters = (text.match(/[А-Яа-яЁё]/g) ?? []).length;
    const parts = letters < 2000 ? [] : splitFragments(text);
    report.push({ label: j.label, chars: text.length, letters, fragments: parts.length });
    for (const p of parts) {
      // Номер страницы — только для PDF: у текста из Word разрывы страниц не совпадают с печатными.
      const page = /\.pdf$/i.test(j.src) ? p.page : null;
      fragments.push({ docId: j.docId, number: j.number, part: j.part, edition: j.edition, clause: j.part === 'na' ? `НП ${p.clause}` : p.clause, page, text: p.text });
    }
  }
  for (const r of report) {
    console.log(`  ${r.fragments ? '✓' : '✗'} ${r.label}: ${r.fragments} фрагм., ${Math.round(r.chars / 1000)} тыс. знаков${r.fragments ? '' : ' — текста нет (скан?) — пропущен'}`);
  }
  console.log(`  Всего фрагментов: ${fragments.length}, знаков: ${Math.round(fragments.reduce((s, f) => s + f.text.length, 0) / 1000)} тыс.`);

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'fragments-preview.json'), JSON.stringify(fragments.slice(0, 400), null, 1));
  if (NO_EMBED) {
    console.log('Эмбеддинги пропущены (--no-embed). Образец фрагментов: server/data/norms-index/fragments-preview.json');
    return;
  }

  const env = readEnv();
  if (!env.GEMINI_API_KEY) throw new Error('Нет GEMINI_API_KEY в server/.env');
  if (!env.GEMINI_EMBED_MODEL) throw new Error('Нет GEMINI_EMBED_MODEL в server/.env (см. server/.env.example)');

  console.log(`3. Эмбеддинги (${env.GEMINI_EMBED_MODEL}, ${DIMS} чисел)`);
  const cachePath = join(OUT_DIR, `embed-cache-${env.GEMINI_EMBED_MODEL}-${DIMS}.jsonl`);
  const cache = new Map();
  if (existsSync(cachePath)) {
    for (const line of readFileSync(cachePath, 'utf8').split('\n')) {
      if (!line) continue;
      const { h, v } = JSON.parse(line);
      cache.set(h, v);
    }
  }
  const texts = fragments.map((f) => documentEmbeddingText(f.number, f.clause, f.text));
  const todo = [...new Set(texts.map(sha))].filter((h) => !cache.has(h));
  const byHash = new Map(texts.map((t) => [sha(t), t]));
  console.log(`  в кэше: ${texts.length - todo.length}, посчитать: ${todo.length}`);
  for (let i = 0; i < todo.length; i += BATCH) {
    const hashes = todo.slice(i, i + BATCH);
    const vectors = await embedBatch(hashes.map((h) => byHash.get(h)), env);
    hashes.forEach((h, k) => {
      cache.set(h, vectors[k]);
      appendFileSync(cachePath, JSON.stringify({ h, v: vectors[k].map((x) => Number(x.toFixed(6))) }) + '\n');
    });
    console.log(`  ${Math.min(i + BATCH, todo.length)} из ${todo.length}`);
    await sleep(1200);
  }

  const vec = new Float32Array(fragments.length * DIMS);
  texts.forEach((t, i) => vec.set(cache.get(sha(t)), i * DIMS));
  writeFileSync(join(OUT_DIR, 'vectors.f32'), Buffer.from(vec.buffer));
  const docs = [...new Map(fragments.map((f) => [f.docId, f])).values()].map((f) => ({
    docId: f.docId,
    number: f.number,
    title: jobs.find((j) => j.docId === f.docId).title,
    fragments: fragments.filter((x) => x.docId === f.docId).length,
  }));
  writeFileSync(
    join(OUT_DIR, 'index.json'),
    JSON.stringify({ model: env.GEMINI_EMBED_MODEL, dims: DIMS, built: new Date().toISOString().slice(0, 10), documents: docs, fragments }),
  );
  console.log(`Готово: ${docs.length} документов, ${fragments.length} фрагментов → server/data/norms-index/`);
}

main().catch((e) => {
  console.error('Ошибка:', e.message);
  process.exitCode = 1;
});
