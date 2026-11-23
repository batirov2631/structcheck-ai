/**
 * Каталог норм из ЕГФНТД → mobile/src/data/norms/egfntd-catalog.json.
 * Запуск в корне проекта: npm run import:egfntd
 *
 * 1. Скачивает страницу https://new-shop.ksm.kz/egfntd/ntdgo/kds/ и берёт 7 разделов (СН, СП, СП EN, СНиП, МСН, МСП, НТП).
 * 2. Для каждой ссылки — HEAD-запрос (если сервер его не понимает — первый байт файла): статус, тип, размер.
 * 3. Повторы по номеру объединяет (основная — рабочая ссылка), национальные приложения — отдельно.
 * 4. Пишет каталог, таблицу для проверки scripts/out/egfntd-check.csv (Excel)
 *    и сравнение со старым каталогом scripts/out/egfntd-vs-old.md.
 * Файлы документов здесь НЕ скачиваются.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  absoluteUrl,
  baseNumber,
  csvRow,
  docId,
  editionYear,
  fileType,
  groupOf,
  isWorking,
  mergeRows,
  officialTitle,
  PAGE_URL,
  parseNumber,
  parsePage,
  SECTIONS,
  specialtiesFor,
} from './egfntd-lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_CATALOG = join(ROOT, 'mobile', 'src', 'data', 'norms', 'egfntd-catalog.json');
const OLD_CATALOG = join(ROOT, 'mobile', 'src', 'data', 'norms', 'norms-catalog.json');
const OUT_DIR = join(ROOT, 'scripts', 'out');
/** Результаты проверки ссылок последнего запуска; «--cached» берёт их вместо новых запросов (для отладки разбора). */
const LINKS_CACHE = join(OUT_DIR, 'egfntd-links.json');
const USE_CACHE = process.argv.includes('--cached');

const USER_AGENT = 'Mozilla/5.0 (compatible; StructCheck-catalog/1.0)';
const PARALLEL = 4;
const PAUSE_MS = 150;
const TIMEOUT_MS = 30_000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { redirect: 'follow', ...init, headers: { 'User-Agent': USER_AGENT, ...init.headers }, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Статус, тип и размер файла без скачивания. */
async function checkLink(url) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      let res = await request(url, { method: 'HEAD' });
      let size = Number(res.headers.get('content-length')) || null;
      if (res.status === 405 || res.status === 501 || (res.ok && size === null)) {
        res = await request(url, { method: 'GET', headers: { Range: 'bytes=0-0' } });
        await res.body?.cancel();
        const range = res.headers.get('content-range');
        size = range ? Number(range.split('/').pop()) || null : Number(res.headers.get('content-length')) || null;
      }
      const status = res.status === 206 ? 200 : res.status;
      return { status, contentType: res.headers.get('content-type'), bytes: size, finalUrl: res.url };
    } catch (e) {
      if (attempt === 2) return { status: 0, contentType: null, bytes: null, error: e?.name === 'AbortError' ? 'timeout' : 'network' };
      await sleep(1000);
    }
  }
}

async function checkAll(urls) {
  const results = new Map();
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < urls.length) {
      const url = urls[next++];
      results.set(url, await checkLink(url));
      done++;
      if (done % 50 === 0 || done === urls.length) console.log(`  проверено ссылок: ${done} из ${urls.length}`);
      await sleep(PAUSE_MS);
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return results;
}

function fileInfo(row) {
  const c = row.check;
  return {
    url: row.url,
    working: isWorking(c),
    httpStatus: c.status,
    type: fileType(row.url, c.contentType),
    bytes: c.bytes,
  };
}

function mb(bytes) {
  return bytes == null ? '' : (bytes / 1024 / 1024).toFixed(1).replace('.', ',');
}

const GROUP_NAMES = {
  '1': 'Группа 1 (номера 1.xx)',
  '2': 'Группа 2 (номера 2.xx)',
  '3': 'Группа 3 (номера 3.xx)',
  '4': 'Группа 4 (номера 4.xx)',
  '5': 'Группа 5 (номера 5.xx)',
  '9': 'Группа 9 (номера 9.xx)',
  EN: 'Еврокоды (СП РК EN)',
  НТП: 'Нормативно-технические пособия (НТП РК)',
  other: 'Другие',
};
const GROUP_ORDER = ['1', '2', '3', '4', '5', '9', 'EN', 'НТП', 'other'];

async function main() {
  let today = new Date().toISOString().slice(0, 10);
  console.log(`Скачиваю ${PAGE_URL}`);
  const page = await request(PAGE_URL, { method: 'GET' });
  if (!page.ok) throw new Error(`Страница ответила ${page.status}`);
  const raw = parsePage(await page.text());
  console.log(`Строк в 7 разделах: ${raw.length}`);

  const rows = raw.map((r) => {
    const parsed = parseNumber(r.code);
    return { ...r, siteCode: r.code, number: parsed.number, annexOf: parsed.annexOf, title: officialTitle(r, parsed), url: r.href ? absoluteUrl(r.href) : null };
  });

  const urls = [...new Set(rows.map((r) => r.url).filter(Boolean))];
  let checks;
  if (USE_CACHE && existsSync(LINKS_CACHE)) {
    const cached = JSON.parse(readFileSync(LINKS_CACHE, 'utf8'));
    checks = new Map(Object.entries(cached.links));
    today = cached.checked;
    const missing = urls.filter((u) => !checks.has(u));
    console.log(`Ссылки — из кэша проверки ${today}${missing.length ? `, новых проверяю: ${missing.length}` : ''}.`);
    for (const [u, c] of await checkAll(missing)) checks.set(u, c);
  } else {
    console.log(`Проверяю ${urls.length} ссылок (HEAD-запросы, по ${PARALLEL} одновременно)…`);
    checks = await checkAll(urls);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(LINKS_CACHE, JSON.stringify({ checked: today, links: Object.fromEntries(checks) }, null, 1));
  for (const r of rows) r.check = r.url ? checks.get(r.url) : { status: 0, contentType: null, bytes: null, error: 'no-link' };

  const merged = mergeRows(rows);
  const documents = merged.map(({ number, main, alternates, annexes, annexOnly }) => {
    const { group, subgroup } = groupOf(number);
    const spec = specialtiesFor(number);
    return {
      id: docId(number),
      number,
      title: annexOnly ? `Национальное приложение к ${number}` : main.title,
      ...(annexOnly ? { annexOnly: true } : {}),
      // Обозначение ровно как на сайте, если номер пришлось поправить (латинская C, «1_03_02_2014»).
      ...(main.siteCode.startsWith(number) ? {} : { siteCode: main.siteCode }),
      siteSection: main.section,
      group,
      subgroup,
      edition: editionYear(number),
      specialties: spec.codes,
      specialtiesByRule: spec.byRule,
      status: 'размещён в ЕГФНТД',
      file: fileInfo(main),
      alternates: alternates.map(fileInfo),
      annexes: annexes.map(fileInfo),
      checked: today,
    };
  });
  documents.sort(
    (a, b) =>
      GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) ||
      a.subgroup.localeCompare(b.subgroup, 'ru', { numeric: true }) ||
      a.number.localeCompare(b.number, 'ru', { numeric: true }),
  );

  const ids = new Set();
  for (const d of documents) {
    if (ids.has(d.id)) throw new Error(`Повтор id ${d.id}`);
    ids.add(d.id);
  }

  const old = JSON.parse(readFileSync(OLD_CATALOG, 'utf8'));
  const catalog = {
    meta: {
      title: 'Каталог строительных норм РК из ЕГФНТД',
      source: PAGE_URL,
      checked: today,
      sections: SECTIONS,
      statusLabel: 'размещён в ЕГФНТД',
      statusRule:
        'Статус означает только, что документ размещён в ЕГФНТД на дату проверки. Действует ли редакция — сверять по ksm.kz / АГСК-1.',
      groups: GROUP_ORDER.filter((g) => documents.some((d) => d.group === g)).map((id) => ({ id, name: GROUP_NAMES[id] })),
      specialtyCodes: old.meta.specialtyCodes,
      specialtyRule:
        'По группе (правила автора 2026-11-23): 5 и EN 1992–1998 → rpzs; 4 → tgv; 3 → arch, design; 1.03-03 → geo; EN 1990/1991, 2.02, 2.04 и не назначенные автором → all.',
    },
    documents,
  };
  writeFileSync(OUT_CATALOG, JSON.stringify(catalog, null, 1) + '\n');

  // ---- таблица для проверки (Excel: разделитель «;», UTF-8 с BOM) ----
  mkdirSync(OUT_DIR, { recursive: true });
  const csv = [
    csvRow(['Номер', 'Название', 'Раздел сайта', 'Группа', 'Подгруппа', 'Специальности', 'По правилу автора', 'Ссылка', 'Рабочая', 'HTTP', 'Тип', 'МБ', 'Запасных ссылок', 'Нац. приложений', 'Проверено']),
    ...documents.map((d) =>
      csvRow([
        d.number, d.title, d.siteSection, d.group, d.subgroup, d.specialties.join(', '), d.specialtiesByRule ? 'да' : 'НЕТ — назначить',
        d.file.url, d.file.working ? 'да' : 'НЕТ', d.file.httpStatus, d.file.type, mb(d.file.bytes), d.alternates.length, d.annexes.length, d.checked,
      ]),
    ),
  ];
  writeFileSync(join(OUT_DIR, 'egfntd-check.csv'), '﻿' + csv.join('\r\n'));

  // ---- сравнение со старым каталогом ----
  const lines = ['# Старый каталог → ЕГФНТД', '', `Проверено ${today}. Совпадение — по номеру без года редакции.`, '', '| Старый | На сайте | Итог |', '|---|---|---|'];
  for (const o of old.documents) {
    if (o.number.toUpperCase().startsWith('ГОСТ')) continue;
    const same = documents.filter((d) => baseNumber(d.number) === baseNumber(o.number));
    // Редакцию сравниваем по году; «*» (документ с изменениями) — та же редакция.
    const oldYear = editionYear(o.number) ?? 0;
    const newest = same.sort((a, b) => (b.edition ?? 0) - (a.edition ?? 0))[0];
    let verdict = 'нет на сайте';
    if (newest && (newest.edition ?? 0) > oldYear) verdict = 'есть новее';
    else if (newest && (newest.edition ?? 0) === oldYear) verdict = 'та же редакция';
    else if (newest) verdict = 'на сайте только старее';
    lines.push(`| ${o.number} | ${same.map((d) => d.number).join(', ') || '—'} | ${verdict} |`);
  }
  writeFileSync(join(OUT_DIR, 'egfntd-vs-old.md'), lines.join('\n') + '\n');

  // ---- сводка ----
  const working = documents.filter((d) => d.file.working).length;
  console.log('');
  console.log(`Документов: ${documents.length} (из ${rows.length} строк). Рабочих основных ссылок: ${working}, битых: ${documents.length - working}.`);
  console.log(`Объединено повторов: ${rows.length - documents.length}. Нац. приложений: ${documents.reduce((s, d) => s + d.annexes.length, 0)}.`);
  console.log('Каталог:', OUT_CATALOG);
  console.log('Таблица для проверки:', join(OUT_DIR, 'egfntd-check.csv'));
  console.log('Сравнение со старым каталогом:', join(OUT_DIR, 'egfntd-vs-old.md'));
}

main().catch((e) => {
  console.error('Ошибка:', e.message);
  process.exitCode = 1;
});
