/**
 * Скачивание основных документов норм в norms-source/egfntd/ (список согласован с автором 2026-11-23).
 * Запуск в корне проекта: node scripts/download-norms-core.mjs
 *
 * Ссылки берутся из каталога mobile/src/data/norms/egfntd-catalog.json (официальный сайт ЕГФНТД).
 * Скачиваются только рабочие файлы (основной + национальные приложения); zip распаковываются рядом
 * (встроенный в Windows tar). Журнал: norms-source/egfntd/manifest.json — номер, ссылка, файл, размер, SHA-256, дата.
 * Уже скачанные файлы с тем же размером повторно не качаются.
 */

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = JSON.parse(readFileSync(join(ROOT, 'mobile', 'src', 'data', 'norms', 'egfntd-catalog.json'), 'utf8'));
const OUT = join(ROOT, 'norms-source', 'egfntd');
const USER_AGENT = 'Mozilla/5.0 (compatible; StructCheck-catalog/1.0)';

export const CORE = [
  // Еврокоды
  'СП РК EN 1990:2002:A1:2005/2011',
  'СП РК EN 1991-1-1:2002/2011',
  'СП РК EN 1991-1-3:2004/2011',
  'СП РК EN 1991-1-3:2003/2017',
  'СП РК EN 1991-1-4:2005/2011',
  'СП РК EN 1992-1-1:2004/2011',
  'СП РК EN 1993-1-1:2005/2011',
  'СП РК EN 1993-1-8:2005/2011',
  'СП РК EN 1997-1:2004/2011',
  'СП РК EN 1998-1:2004/2012',
  // сейсмика, климат, пожарная
  'СП РК 2.03-30-2017',
  'СП РК 2.03-31-2020',
  'СП РК 2.04-01-2017',
  'СН РК 2.02-01-2023',
  'СН РК 2.04-07-2022',
  'СН РК 2.04-01-2011',
  'СН РК 2.04-02-2011',
  'СН РК 2.01-01-2013',
  // здания
  'СН РК 3.02-01-2023',
  'СН РК 3.02-02-2023',
  'СН РК 3.02-07-2014',
  'СН РК 3.02-37-2013',
  'СН РК 3.02-27-2019',
  'СН РК 3.02-08-2013',
  'СП РК 3.06-101-2012',
  // основания и конструкции
  'СН РК 5.01-01-2013',
  'СН РК 5.01-02-2013',
  'СН РК 5.01-03-2013',
  'СП РК 5.01-101-2013',
  'СП РК 5.01-102-2013',
  'СП РК 5.01-103-2013',
  'СН РК 5.03-07-2013',
  'СП РК 5.03-107-2013',
  // прочее
  'СН РК 1.03-03-2018',
  'СН РК 1.02-03-2022',
  'СП РК 4.02-101-2012',
  'СН РК 4.01-02-2013',
  'СП РК 4.01-101-2012',
  'МСН 4.03-01-2003',
];

/** Имя файла по номеру: «СП РК EN 1993-1-1:2005/2011» → «СП РК EN 1993-1-1_2005-2011». */
export function safeName(number) {
  return number.replace(/[:]/g, '_').replace(/[\\/*?"<>|]/g, '-').trim();
}

async function download(url, path) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(path, buf);
  return buf;
}

function unzip(path, dir) {
  mkdirSync(dir, { recursive: true });
  // tar в Windows 10+ (bsdtar) умеет zip.
  execFileSync('tar', ['-xf', path, '-C', dir], { stdio: 'pipe' });
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const manifestPath = join(OUT, 'manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { files: [] };
  const today = new Date().toISOString().slice(0, 10);
  const skipped = [];
  let total = 0;

  for (const number of CORE) {
    const doc = CATALOG.documents.find((d) => d.number === number);
    if (!doc) {
      skipped.push(`${number}: нет в каталоге`);
      continue;
    }
    const files = [
      { kind: 'документ', file: doc.file, name: safeName(number) },
      ...doc.annexes.map((a, i) => ({ kind: 'национальное приложение', file: a, name: `${safeName(number)} НП${doc.annexes.length > 1 ? i + 1 : ''}` })),
    ];
    for (const { kind, file, name } of files) {
      if (!file.working) {
        skipped.push(`${number} (${kind}): файл на сайте недоступен`);
        continue;
      }
      const fileName = `${name}.${file.type}`;
      const path = join(OUT, fileName);
      if (existsSync(path) && file.bytes && statSync(path).size === file.bytes) {
        console.log(`  уже есть: ${fileName}`);
        total += file.bytes;
        continue;
      }
      process.stdout.write(`  ${fileName} … `);
      try {
        const buf = await download(file.url, path);
        total += buf.length;
        const entry = {
          number,
          kind,
          url: file.url,
          file: fileName,
          bytes: buf.length,
          sha256: createHash('sha256').update(buf).digest('hex'),
          downloaded: today,
        };
        if (file.type === 'zip') {
          try {
            unzip(path, join(OUT, name));
            entry.unzippedTo = name;
          } catch (e) {
            entry.unzipError = String(e.message ?? e).slice(0, 200);
          }
        }
        manifest.files = manifest.files.filter((f) => f.file !== fileName);
        manifest.files.push(entry);
        console.log(`${(buf.length / 1048576).toFixed(1)} МБ${entry.unzipError ? ' (zip не распакован!)' : ''}`);
      } catch (e) {
        skipped.push(`${number} (${kind}): ошибка скачивания — ${e.message}`);
        console.log('ошибка');
      }
      await new Promise((r) => setTimeout(r, 300));
    }
  }

  manifest.source = 'https://new-shop.ksm.kz/egfntd/ntdgo/kds/';
  manifest.updated = today;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + '\n');
  console.log(`\nГотово: ${(total / 1048576).toFixed(0)} МБ в ${OUT}`);
  if (skipped.length) console.log('Не скачано:\n  ' + skipped.join('\n  '));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error('Ошибка:', e.message);
    process.exitCode = 1;
  });
}
