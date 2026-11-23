/**
 * Разбор каталога ЕГФНТД (https://new-shop.ksm.kz/egfntd/ntdgo/kds/) — чистые функции без сети.
 * Их проверяет scripts/egfntd-lib.test.mjs (node --test).
 *
 * Номера, названия и ссылки берутся только со страницы сайта. Сами нормы здесь не трактуются:
 * «группа» — это первая цифра номера (1…5) с подгруппой (2.04), у Еврокодов — номер EN.
 */

export const SITE = 'https://new-shop.ksm.kz';
export const PAGE_URL = `${SITE}/egfntd/ntdgo/kds/`;

/** Разделы страницы, которые берём (точные заголовки аккордеонов), и короткие коды. */
export const SECTIONS = [
  { id: 'sn', title: 'Строительные нормы Республики Казахстан (СН РК)' },
  { id: 'sp', title: 'Свод правил Республики Казахстан (СП РК)' },
  { id: 'sp-en', title: 'Свод правил Республики Казахстан (СП РК EN)' },
  { id: 'snip', title: 'Строительные нормы и правила Республики Казахстан (СНиП РК)' },
  { id: 'msn', title: 'Межгосударственные строительные нормы' },
  { id: 'msp', title: 'Межгосударственный свод правил по проектированию и строительству' },
  { id: 'ntp', title: 'Нормативно-техническое пособие Республики Казахстан (НТП РК)' },
];

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ndash: '–', mdash: '—' };

export function decodeHtml(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

function clean(s) {
  return decodeHtml(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** Строки таблиц нужных разделов: { section, code, href, linkText }. */
export function parsePage(html) {
  const rows = [];
  const parts = html.split(/<div class="ntdgo-group" data-group-idx="\d+">/).slice(1);
  for (const part of parts) {
    const titleMatch = part.match(/ntdgo-group-title">([\s\S]*?)<\/span>/);
    if (!titleMatch) continue;
    const section = SECTIONS.find((s) => s.title === clean(titleMatch[1]));
    if (!section) continue;
    const countMatch = part.match(/ntdgo-group-count">\s*(\d+)\s*док\./);
    let n = 0;
    for (const tr of part.match(/<tr>[\s\S]*?<\/tr>/g) ?? []) {
      const code = tr.match(/ntdgo-code">([\s\S]*?)<\/td>/);
      if (!code) continue;
      const a = tr.match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      rows.push({ section: section.id, code: clean(code[1]), href: a ? decodeHtml(a[1]) : null, linkText: a ? clean(a[2]) : '' });
      n++;
    }
    if (countMatch && Number(countMatch[1]) !== n) {
      throw new Error(`Раздел «${section.title}»: на сайте написано ${countMatch[1]} док., а в таблице ${n}. Страница изменилась?`);
    }
  }
  return rows;
}

const NUMBER_RE =
  /^(СП РК EN|СН РК|СП РК|СНиП РК|СНиП|МСН|МСП|НТП РК)\s+([0-9A-Za-zА-Яа-я.\-:/*+]+(?:\s*:\s*[0-9/]+)?)/;

/** Латинские буквы-двойники в начале обозначения («CП РК» с латинской C) → кириллица; «EN» не трогаем. */
function fixPrefix(text) {
  const firstDigit = text.search(/\d/);
  const head = firstDigit < 0 ? text : text.slice(0, firstDigit);
  const fixed = head
    .split(' ')
    .map((w) => (w === 'EN' ? w : w.replace(/[CHPKMEOT]/g, (c) => ({ C: 'С', H: 'Н', P: 'Р', K: 'К', M: 'М', E: 'Е', O: 'О', T: 'Т' })[c])))
    .join(' ');
  return fixed + (firstDigit < 0 ? '' : text.slice(firstDigit));
}

/**
 * Номер документа из ячейки «Обозначение»: «СН РК 3.03-15-2014 (изм. 15.11.18_235-НК)» →
 * { number: 'СН РК 3.03-15-2014', rest: '(изм. 15.11.18_235-НК)', annexOf: null }.
 * «НП к СП РК EN 1990…» — национальное приложение: annexOf — номер основного документа.
 */
export function parseNumber(code) {
  let text = fixPrefix(code.replace(/\s+/g, ' ').trim())
    .replace(/(СН РК|СП РК)(\d)/, '$1 $2')
    // «СН РК 1_03_02_2014» (так на сайте) → «СН РК 1.03-02-2014»
    .replace(/(\d)_(\d\d)_(\d\d)_((?:19|20)\d\d)/, '$1.$2-$3-$4')
    .replace(/EN(\d)/, 'EN $1');
  const annex = text.match(/^НП\s+к\s+/i);
  if (annex) text = text.slice(annex[0].length);
  const m = text.match(NUMBER_RE);
  if (!m) return { number: text, rest: '', annexOf: null };
  const number = `${m[1]} ${m[2].replace(/\s+/g, '')}`.replace(/[.,;]$/, '');
  return { number, rest: text.slice(m[0].length).trim(), annexOf: annex ? number : null };
}

/** Номер без года редакции: «СН РК 2.04-01-2011» → «СН РК 2.04-01»; «СП РК EN 1993-1-1:2005/2011» → «СП РК EN 1993-1-1». */
export function baseNumber(number) {
  // Еврокоды: всё до первого «:» («СП РК EN 1990:2002+A1:2005/2011» и «…1990:2002:A1…» — один документ).
  const en = number.match(/^(СП РК EN [^:]+)/);
  if (en) return en[1].trim();
  return number
    .replace(/\*+$/, '')
    .replace(/:\s*[\d/]+$/, '')
    .replace(/-(19|20)\d\d$/, '')
    .trim();
}

/** Год редакции из номера (для сравнения): последний год в номере, иначе null. */
export function editionYear(number) {
  const years = [...number.matchAll(/(19|20)\d\d/g)].map((m) => Number(m[0]));
  return years.length ? years[years.length - 1] : null;
}

/** Официальное название: текст ссылки; если он повторяет обозначение — то, что после номера (без кавычек). */
export function officialTitle(row, parsed) {
  let t = row.linkText;
  if (!t || t === row.code || t.startsWith(parsed.number)) t = parsed.rest || t.slice(parsed.number.length);
  t = t.replace(/^[\s«"]+|[\s»"]+$/g, '').replace(/\s*\(изм[^)]*\)\s*/gi, ' ').trim();
  return t || parsed.number;
}

/** Ссылка — национальное приложение (файл «НП к СП РК EN …»). */
export function isNationalAnnex(href) {
  try {
    const name = decodeURIComponent(href.split('/').pop() ?? '');
    return /^НП\s/i.test(name);
  } catch {
    return false;
  }
}

export function absoluteUrl(href) {
  return new URL(href, SITE).href;
}

/** Группа по номеру: { group: '2', subgroup: '2.04' } или EN — { group: 'EN', subgroup: 'EN 1993' }. */
export function groupOf(number) {
  const en = number.match(/EN\s*(\d{4})/);
  if (en) return { group: 'EN', subgroup: `EN ${en[1]}` };
  const m = number.match(/^(?:СН РК|СП РК|СНиП РК|СНиП|МСН|МСП)\s+(\d)\.(\d\d)/);
  if (m) return { group: m[1], subgroup: `${m[1]}.${m[2]}` };
  if (number.startsWith('НТП РК')) return { group: 'НТП', subgroup: 'НТП' };
  return { group: 'other', subgroup: 'other' };
}

/**
 * Специальности по группе — правила автора (2026-11-23):
 *  5 и Еврокоды 1992–1998 → rpzs; 4 → tgv; 3 и 2.04 → arch, design; номер 1.03-03 → geo;
 *  основы (EN 1990, 1991), климат, пожарная → all. Не названное автором → all (ничего не прячем),
 *  такие группы скрипт печатает отдельно, чтобы автор их назначил.
 */
export function specialtiesFor(number) {
  const { group, subgroup } = groupOf(number);
  if (group === 'EN') {
    const n = Number(subgroup.slice(3));
    if (n >= 1992 && n <= 1998) return { codes: ['rpzs'], byRule: true };
    if (n === 1990 || n === 1991) return { codes: ['all'], byRule: true };
    return { codes: ['all'], byRule: false };
  }
  if (/\s1\.03-03(-|$)/.test(number)) return { codes: ['geo'], byRule: true };
  if (group === '5') return { codes: ['rpzs'], byRule: true };
  if (group === '4') return { codes: ['tgv'], byRule: true };
  if (group === '3') return { codes: ['arch', 'design'], byRule: true };
  // 2.04 автор отнёс к arch, design, а климат — ко всем; климатология сама в 2.04 — поэтому «все».
  if (subgroup === '2.04') return { codes: ['all'], byRule: true };
  if (subgroup === '2.02') return { codes: ['all'], byRule: true }; // пожарная
  return { codes: ['all'], byRule: false };
}

/** id для приложения: «СП РК EN 1993-1-1:2005/2011» → «sp-rk-en-1993-1-1-2005-2011». */
export function docId(number) {
  const tr = { СНиП: 'snip', СН: 'sn', СП: 'sp', РК: 'rk', МСН: 'msn', МСП: 'msp', НТП: 'ntp', EN: 'en' };
  return number
    .split(/\s+/)
    .map((w) => tr[w] ?? w)
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/\./g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Результат проверки ссылки: рабочая — ответ 2xx и не HTML-страница. */
export function isWorking(check) {
  return check.status >= 200 && check.status < 300 && !/text\/html/i.test(check.contentType ?? '');
}

/** Тип файла по ответу сервера или по расширению. */
export function fileType(url, contentType) {
  const ext = (url.split('?')[0].split('.').pop() ?? '').toLowerCase();
  if (['pdf', 'zip', 'doc', 'docx', 'rar'].includes(ext)) return ext;
  if (/pdf/i.test(contentType ?? '')) return 'pdf';
  if (/zip/i.test(contentType ?? '')) return 'zip';
  return ext || 'unknown';
}

/**
 * Объединить строки с одинаковым номером. Основная ссылка — первая рабочая (не национальное приложение),
 * национальные приложения — отдельно, остальные ссылки — запасные.
 */
export function mergeRows(rows) {
  // Ключ — id номера: «1990:2002:A1» и «1990:2002+A1» (так написано у приложения) — один документ.
  const byId = new Map();
  for (const r of rows) {
    const key = docId(r.annexOf ?? r.number);
    const list = byId.get(key) ?? [];
    list.push(r);
    byId.set(key, list);
  }
  const annexRow = (r) => Boolean(r.annexOf) || isNationalAnnex(r.href ?? '');
  const docs = [];
  for (const list of byId.values()) {
    const annexes = list.filter(annexRow);
    const mains = list.filter((r) => !annexRow(r));
    const number = (mains[0] ?? list[0]).annexOf ?? (mains[0] ?? list[0]).number;
    const pool = mains.length ? mains : list;
    const main = pool.find((r) => r.check && isWorking(r.check)) ?? pool[0];
    docs.push({
      number,
      main,
      alternates: pool.filter((r) => r !== main),
      annexes: mains.length ? annexes : [],
      /** На сайте есть только национальное приложение (основного файла с этим номером нет). */
      annexOnly: mains.length === 0,
    });
  }
  return docs;
}

/** Строка CSV: в кавычках, кавычки удвоены. */
export function csvRow(cells) {
  return cells.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';');
}
