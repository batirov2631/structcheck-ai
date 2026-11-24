/**
 * Индекс норм для ИИ-чата (поиск по нормам, RAG).
 * Запуск в корне проекта: npm run index:norms             — всё: файлы → текст → фрагменты → эмбеддинги
 *                         npm run index:norms -- --no-embed — без Gemini: список файлов и сколько текста
 *
 * 1. Файлы: скрипт сам обходит norms-source/, распаковывает zip (встроенный в Windows tar), по имени
 *    файла определяет номер документа и сверяет с каталогом ЕГФНТД. Если один документ лежит в нескольких
 *    файлах — берёт лучший: редакция с изм. 2021 → Word → PDF (повторы перечисляет).
 * 2. Текст: docx/doc — через Word (scripts/extract-text.ps1), pdf — pdfjs-dist (только русские страницы),
 *    txt — как есть. Кэш: norms-source/text/. Файлы без текста (сканы, повреждённые) — перечисляет.
 * 3. Фрагменты по пунктам, до ~2500 знаков (scripts/norms-index-lib.mjs).
 * 4. Эмбеддинги Gemini: модель и ключ — из server/.env (GEMINI_EMBED_MODEL, GEMINI_API_KEY), в коде их нет.
 *    Бесплатный тариф — 1000 текстов в день: скрипт тратит не больше 850 (остальное — на вопросы в чате),
 *    между пачками пауза, при 429 — повтор. Кэш: повторный запуск досчитывает только новое.
 *    Очередь: сначала документы из подборок (mobile/src/data/norms/collections.json).
 * Результат: server/data/norms-index/ (index.json + vectors.f32). В git не попадает: там полные тексты норм.
 */

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { baseNumber } from './egfntd-lib.mjs';
import {
  cleanText,
  documentEmbeddingText,
  editionOf,
  fileScore,
  isAnnexFile,
  isRussianPage,
  normalize,
  numberFromFileName,
  splitFragments,
} from './norms-index-lib.mjs';
import { extractPdfText } from './pdf-text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = JSON.parse(readFileSync(join(ROOT, 'mobile', 'src', 'data', 'norms', 'egfntd-catalog.json'), 'utf8'));
const COLLECTIONS = JSON.parse(readFileSync(join(ROOT, 'mobile', 'src', 'data', 'norms', 'collections.json'), 'utf8'));
const SRC_DIR = join(ROOT, 'norms-source');
const TEXT_DIR = join(SRC_DIR, 'text');
const OUT_DIR = join(ROOT, 'server', 'data', 'norms-index');
const DIMS = 768;
const BATCH = 50;
/** Фрагменты крупнее (решение автора 2026-11-24): меньше эмбеддингов, индекс за ~4 дня бесплатного лимита. */
const CHUNK = { maxChars: 2500, minChars: 600 };
const NO_EMBED = process.argv.includes('--no-embed');
/**
 * Бесплатный тариф Google: 1000 текстов в день на модель эмбеддингов (каждый вопрос в чате — тоже 1).
 * Скрипт тратит не больше 850 в день, чтобы на вопросы оставался запас.
 */
const DAILY_BUDGET = 850;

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

// ---- 1. файлы ----

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (p !== TEXT_DIR) out.push(...walk(p));
    } else out.push(p);
  }
  return out;
}

/** Распаковать zip, у которых ещё нет папки рядом (и вложенные архивы — до трёх уровней). */
function unzipAll() {
  for (let round = 0; round < 3; round++) {
    const fresh = walk(SRC_DIR).filter((f) => /\.zip$/i.test(f) && !existsSync(f.replace(/\.zip$/i, '')));
    if (!fresh.length) return;
    for (const z of fresh) {
      const to = z.replace(/\.zip$/i, '');
      mkdirSync(to, { recursive: true });
      try {
        execFileSync('tar', ['-xf', z, '-C', to], { stdio: 'pipe' });
        console.log(`  распакован: ${relative(SRC_DIR, z)}`);
      } catch {
        console.log(`  ✗ не распаковался: ${relative(SRC_DIR, z)}`);
      }
    }
  }
}

/** Документ каталога для номера из имени файла; у Еврокодов — основной документ (не «только НП»). */
function findCatalogDoc(number) {
  const exact = CATALOG.documents.find((d) => d.number === number);
  if (exact) return exact;
  const base = baseNumber(number);
  const same = CATALOG.documents.filter((d) => baseNumber(d.number) === base);
  return same.find((d) => !d.annexOnly) ?? same[0] ?? null;
}

function discoverJobs() {
  unzipAll();
  const files = walk(SRC_DIR).filter((f) => /\.(pdf|docx|doc|txt)$/i.test(f));
  const unknown = [];
  const byKey = new Map();
  for (const f of files) {
    const name = basename(f);
    const number = numberFromFileName(name) ?? numberFromFileName(basename(dirname(f)));
    const doc = number ? findCatalogDoc(number) : null;
    if (!doc) {
      unknown.push(relative(SRC_DIR, f));
      continue;
    }
    const part = isAnnexFile(name) ? 'na' : 'main';
    const key = `${doc.id}|${part}`;
    const list = byKey.get(key) ?? [];
    list.push({ path: f, score: fileScore(relative(SRC_DIR, f)), size: statSync(f).size, doc, part });
    byKey.set(key, list);
  }

  const priority = [...new Set([...COLLECTIONS.collections.flatMap((c) => c.docs.map((d) => d.number)), ...COLLECTIONS.basic])];
  const rank = (number) => {
    const i = priority.findIndex((p) => p === number || baseNumber(p) === baseNumber(number));
    return i < 0 ? 1000 : i;
  };

  const jobs = [];
  const skipped = [];
  for (const list of byKey.values()) {
    list.sort((a, b) => b.score - a.score || b.size - a.size);
    const best = list[0];
    skipped.push(...list.slice(1).map((x) => relative(SRC_DIR, x.path)));
    const rel = relative(SRC_DIR, best.path);
    jobs.push({
      docId: best.doc.id,
      number: best.doc.number,
      title: best.doc.title,
      part: best.part,
      edition: editionOf(rel),
      label: `${best.doc.number}${best.part === 'na' ? ' (НП)' : ''}`,
      src: best.path,
      rel,
      // В имени — хеш пути: выбрали другой файл — текст извлечётся заново.
      dst: join(TEXT_DIR, `${best.doc.id}__${best.part}__${sha(rel).slice(0, 8)}.txt`),
    });
  }
  jobs.sort((a, b) => rank(a.number) - rank(b.number) || a.number.localeCompare(b.number, 'ru', { numeric: true }) || a.part.localeCompare(b.part));
  return { jobs, skipped, unknown };
}

// ---- 2. текст ----

async function extractAll(jobs) {
  mkdirSync(TEXT_DIR, { recursive: true });
  const wordJobs = jobs.filter((j) => /\.(docx?|rtf)$/i.test(j.src) && !existsSync(j.dst));
  if (wordJobs.length) {
    console.log(`  Word: ${wordJobs.length} файлов doc/docx…`);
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
      console.log(`  ${j.label}: Word не открыл файл, беру pdf рядом`);
      j.src = pdf;
      j.rel = relative(SRC_DIR, pdf);
    }
    if (/\.pdf$/i.test(j.src)) {
      let text;
      try {
        ({ text } = await extractPdfText(j.src));
      } catch (e) {
        console.log(`  ✗ ${j.label}: PDF не открывается (${e.message})`);
        continue;
      }
      // Оставляем маркеры всех страниц (номер страницы PDF), но текст — только русских.
      const pages = text.split('\f').slice(1).map((t) => (isRussianPage(t) ? t : ''));
      writeFileSync(j.dst, pages.map((t) => `\f${t}`).join('\n'));
    } else if (/\.txt$/i.test(j.src)) {
      writeFileSync(j.dst, readFileSync(j.src, 'utf8'));
    }
  }
}

// ---- 4. эмбеддинги ----

class DailyLimitError extends Error {
  constructor() {
    super('Дневной лимит Google на эмбеддинги исчерпан.');
  }
}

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
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
      });
    } catch {
      // Оборвалась связь (Wi-Fi, раздача с телефона) — подождать и повторить.
      console.log(`  нет связи с Google, повтор через 30 с… (попытка ${attempt})`);
      await sleep(30_000);
      continue;
    }
    if (res.ok) {
      const data = await res.json();
      return data.embeddings.map((e) => normalize(e.values));
    }
    const msg = await res.text();
    if (res.status === 429 || res.status === 503) {
      // Дневной лимит бесплатного тарифа — ждать минуту бессмысленно.
      if (/PerDay|per day/i.test(msg)) throw new DailyLimitError();
      console.log(`  Google просит подождать (${res.status}), повтор через минуту… (попытка ${attempt})`);
      await sleep(65_000);
      continue;
    }
    throw new Error(`Gemini ответил ${res.status}: ${msg.slice(0, 300)}`);
  }
  throw new Error('Google долго не отвечает — попробуйте позже.');
}

/** «Сегодня» по времени Google: лимит обнуляется в полночь по Тихоокеанскому времени (13:00 в Алматы). */
function googleDay(now = new Date()) {
  return new Date(now.getTime() - 8 * 3600_000).toISOString().slice(0, 10);
}

function readUsage(path) {
  try {
    const u = JSON.parse(readFileSync(path, 'utf8'));
    return u.day === googleDay() ? u : { day: googleDay(), sent: 0 };
  } catch {
    return { day: googleDay(), sent: 0 };
  }
}

/** Индекс только из документов, у которых посчитаны все фрагменты: чат ищет по ним уже сейчас. */
function writeIndex(fragments, texts, cache, jobs, model) {
  const ready = new Set(
    [...new Set(fragments.map((f) => f.docId))].filter((id) => fragments.every((f, i) => f.docId !== id || cache.has(sha(texts[i])))),
  );
  const keep = fragments.map((f, i) => ({ f, t: texts[i] })).filter(({ f }) => ready.has(f.docId));
  const vec = new Float32Array(keep.length * DIMS);
  keep.forEach(({ t }, i) => vec.set(cache.get(sha(t)), i * DIMS));
  writeFileSync(join(OUT_DIR, 'vectors.f32'), Buffer.from(vec.buffer));
  const docs = [...ready].map((docId) => {
    const j = jobs.find((x) => x.docId === docId);
    return { docId, number: j.number, title: j.title, fragments: keep.filter(({ f }) => f.docId === docId).length };
  });
  writeFileSync(
    join(OUT_DIR, 'index.json'),
    JSON.stringify({ model, dims: DIMS, built: new Date().toISOString().slice(0, 10), documents: docs, fragments: keep.map(({ f }) => f) }),
  );
  return { docs, fragments: keep.length };
}

async function main() {
  console.log('1. Файлы в norms-source/');
  const { jobs, skipped, unknown } = discoverJobs();
  console.log(`  к индексации: ${jobs.length} файлов, повторов пропущено: ${skipped.length}, не распознано: ${unknown.length}`);
  if (unknown.length) console.log('  Не распознан номер документа (пропущены):\n    ' + unknown.join('\n    '));

  console.log('2. Текст');
  await extractAll(jobs);

  console.log('3. Фрагменты');
  const fragments = [];
  const report = [];
  for (const j of jobs) {
    if (!existsSync(j.dst)) {
      report.push({ j, chars: 0, fragments: 0 });
      continue;
    }
    const text = cleanText(readFileSync(j.dst, 'utf8'), j.number);
    const letters = (text.match(/[А-Яа-яЁё]/g) ?? []).length;
    const parts = letters < 2000 ? [] : splitFragments(text, CHUNK);
    report.push({ j, chars: letters < 2000 ? 0 : text.length, fragments: parts.length });
    for (const p of parts) {
      // Номер страницы — только для PDF: у текста из Word разрывы страниц не совпадают с печатными.
      const page = /\.pdf$/i.test(j.src) ? p.page : null;
      fragments.push({
        docId: j.docId,
        number: j.number,
        part: j.part,
        edition: j.edition,
        clause: j.part === 'na' ? `НП ${p.clause}` : p.clause,
        page,
        text: p.text,
      });
    }
  }
  for (const r of report) {
    const what = r.fragments
      ? `${Math.round(r.chars / 1000)} тыс. знаков, ${r.fragments} фрагм.`
      : 'ТЕКСТА НЕТ (скан или файл повреждён) — пропущен';
    console.log(`  ${r.fragments ? '✓' : '✗'} ${r.j.label}${r.j.edition ? ` [${r.j.edition}]` : ''} — ${what}  ← ${r.j.rel.replace(/\\/g, '/')}`);
  }
  console.log(`  Всего: ${fragments.length} фрагментов, ${Math.round(fragments.reduce((s, f) => s + f.text.length, 0) / 1000)} тыс. знаков.`);

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'fragments-preview.json'), JSON.stringify(fragments.slice(0, 300), null, 1));
  if (NO_EMBED) {
    console.log(`Эмбеддинги пропущены (--no-embed). При бюджете ${DAILY_BUDGET} в день понадобится ≈ ${Math.ceil(fragments.length / DAILY_BUDGET)} дн.`);
    return;
  }

  const env = readEnv();
  if (!env.GEMINI_API_KEY) throw new Error('Нет GEMINI_API_KEY в server/.env');
  if (!env.GEMINI_EMBED_MODEL) throw new Error('Нет GEMINI_EMBED_MODEL в server/.env (см. server/.env.example)');

  console.log(`4. Эмбеддинги (${env.GEMINI_EMBED_MODEL}, ${DIMS} чисел)`);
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
  // Порядок — как у файлов: сначала документы из подборок.
  const todo = [...new Set(texts.map(sha))].filter((h) => !cache.has(h));
  const byHash = new Map(texts.map((t) => [sha(t), t]));
  const usagePath = join(OUT_DIR, 'embed-usage.json');
  const usage = readUsage(usagePath);
  const left = Math.max(0, DAILY_BUDGET - usage.sent);
  console.log(`  в кэше: ${texts.length - todo.length}, посчитать: ${todo.length}`);
  console.log(`  сегодня отправлено ${usage.sent}, можно ещё ${left} (из ${DAILY_BUDGET}; остальное — запас под вопросы в чате)`);
  let stoppedByLimit = false;
  try {
    for (let i = 0; i < Math.min(todo.length, left); i += BATCH) {
      const hashes = todo.slice(i, Math.min(i + BATCH, left));
      const vectors = await embedBatch(hashes.map((h) => byHash.get(h)), env);
      hashes.forEach((h, k) => {
        cache.set(h, vectors[k]);
        appendFileSync(cachePath, JSON.stringify({ h, v: vectors[k].map((x) => Number(x.toFixed(6))) }) + '\n');
      });
      usage.sent += hashes.length;
      writeFileSync(usagePath, JSON.stringify(usage));
      console.log(`  ${i + hashes.length} из ${todo.length}`);
      await sleep(1500);
    }
  } catch (e) {
    if (!(e instanceof DailyLimitError)) throw e;
    stoppedByLimit = true;
    usage.sent = Math.max(usage.sent, DAILY_BUDGET);
    writeFileSync(usagePath, JSON.stringify(usage));
  }

  const built = writeIndex(fragments, texts, cache, jobs, env.GEMINI_EMBED_MODEL);
  const remaining = todo.filter((h) => !cache.has(h)).length;
  console.log(`Индекс: ${built.docs.length} документов готовы, ${built.fragments} фрагментов → server/data/norms-index/`);
  if (remaining > 0) {
    console.log(
      `${stoppedByLimit ? 'Google: дневной лимит исчерпан.' : 'Дневной запас скрипта израсходован.'} Осталось фрагментов: ${remaining} ` +
        `(≈ ${Math.ceil(remaining / DAILY_BUDGET)} дн.). Запустите npm run index:norms завтра после 13:00 — продолжит с того же места.`,
    );
  } else {
    console.log('Все документы проиндексированы.');
  }
  console.log('Перезапустите сервер (npm run dev), чтобы он подхватил индекс.');
}

main().catch((e) => {
  console.error('Ошибка:', e.message);
  process.exitCode = 1;
});
