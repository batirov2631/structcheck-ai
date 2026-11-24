/**
 * Индекс норм для ИИ — чистые функции (тесты: scripts/norms-index-lib.test.mjs).
 *  1. Текст: только русские страницы (PDF РК двуязычные: сначала казахский текст, потом русский),
 *     без колонтитулов, оглавления; формулы Word (по символу в строке) склеиваются.
 *  2. Фрагменты: по номерам пунктов («5.3.2», «6.2.1»), до ~1500 знаков; мелкие соседние пункты объединяются.
 */

/** Буквы казахского алфавита, которых нет в русском (и ошибки шрифтов PDF: ҧ, Ҥ). */
const KZ_LETTERS = /[ӘәҒғҚқҢңӨөҰұҮүҺһІіҧҤҥ]/g;
const CYRILLIC = /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІіҧҤҥ]/g;

/** Доля казахских букв среди кириллицы (0…1); нет кириллицы — 0. */
export function kazakhShare(text) {
  const cyr = (text.match(CYRILLIC) ?? []).length;
  if (cyr === 0) return 0;
  return (text.match(KZ_LETTERS) ?? []).length / cyr;
}

/** Русская страница: казахских букв меньше 2 %. */
export function isRussianPage(text) {
  return kazakhShare(text) < 0.02;
}

/**
 * Привести текст к виду для нарезки:
 *  - символы Word: \r → перенос, \x07 (ячейка таблицы) → « | », \x0b → перенос;
 *  - математические буквы (𝑁, 𝛾) → обычные (NFKC);
 *  - формулы «по символу в строке» склеиваются в одну строку;
 *  - строки оглавления (точки или многоточия до номера страницы) убираются.
 */
export function cleanText(raw, docNumber = '') {
  let t = raw
    .replace(/\r\n?/g, '\n')
    // оглавление Word: «6.2.3 Центрально-растянутые элементы<TAB>49»
    .split('\n')
    .filter((l) => !/\t\s*\d{1,3}\s*$/.test(l) && (l === '' || l.replace(/[\t ]/g, '') !== ''))
    .join('\n')
    .replace(/\x07/g, ' | ')
    .replace(/\x0b/g, '\n')
    .normalize('NFKC')
    .replace(/[ \t ]+/g, ' ');

  // Только пробелы: String.trim() убрал бы и маркер страницы «\f».
  const lines = t.split('\n').map((l) => l.replace(/^[ \t]+|[ \t]+$/g, ''));
  const out = [];
  for (const line of lines) {
    if (/(\.{4,}|…{2,}|…\s*\.)\s*\d*\s*$/.test(line)) continue; // оглавление
    if (/^\d{1,3}$/.test(line) && out.length && out[out.length - 1] === '') continue; // номер страницы
    if (docNumber && line.replace(/\s+/g, ' ') === docNumber) continue; // колонтитул с номером документа
    // Короткие «осколки» формулы приклеиваем к предыдущей строке без пробела.
    const prev = out[out.length - 1];
    const isFormulaBit = line.length > 0 && line.length <= 6 && !/[А-Яа-яЁёA-Za-z]{3,}/.test(line) && !/^\d+(\.\d+)+$/.test(line);
    if (isFormulaBit && prev && prev.length > 0) {
      out[out.length - 1] = prev.length <= 40 && !/[.:;]$/.test(prev) ? prev + line : `${prev} ${line}`;
      continue;
    }
    out.push(line);
  }
  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[ \n]+|[ \n]+$/g, ''); // не trim(): он срезал бы маркер страницы «\f»
}

/** Строка начинается с номера пункта: «6.2.3 Центрально-…», «4.1 Цель», «3.1 Нагрузки:». Возвращает номер или null. */
export function clauseAt(line) {
  const m = line.match(/^(\d{1,2}(?:\.\d{1,3}){1,4})\.?\s+(?=[А-ЯЁA-Z«"(])/);
  if (m) return m[1];
  // пункт приложения: «AB.1 Статический расчёт», «В.2 Общие положения»
  const a = line.match(/^([A-ZА-ЯЁ]{1,2}\.\d{1,3}(?:\.\d{1,3}){0,3})\.?\s+(?=[А-ЯЁA-Z«"(])/);
  if (a) return a[1];
  // раздел: «5 ТРЕБОВАНИЯ К …», «6 ПРЕДЕЛЬНЫЕ СОСТОЯНИЯ»
  const s = line.match(/^(\d{1,2})\.?\s+[А-ЯЁ][А-ЯЁ ,\-–]{5,}$/);
  return s ? s[1] : null;
}

/** Номер страницы PDF по позиции в тексте с маркерами «\f». */
function pageAt(markers, pos) {
  let page = null;
  for (let i = 0; i < markers.length && markers[i] <= pos; i++) page = i + 1;
  return page;
}

/**
 * Нарезка на фрагменты по пунктам.
 * Пункт длиннее maxChars режется по предложениям; пункты короче minChars объединяются с соседними
 * (метка «3.1–3.5»). Текст до первого пункта — фрагмент «вводная часть».
 */
export function splitFragments(text, { maxChars = 1500, minChars = 300 } = {}) {
  const markers = [];
  for (let i = text.indexOf('\f'); i !== -1; i = text.indexOf('\f', i + 1)) markers.push(i);
  const clauses = [];
  let current = { clause: null, start: 0, lines: [] };
  let pos = 0;
  for (const line of text.split('\n')) {
    const clean = line.replace(/\f/g, '').trim();
    // «Предисловие», «Введение», «Содержание» — свой блок, а не продолжение предыдущего пункта.
    const intro = /^(национальное\s+)?(предисловие|введение|содержание)$/i.exec(clean);
    const c = clean ? (intro ? intro[0].toLowerCase() : clauseAt(clean)) : null;
    if (c) {
      if (current.lines.join('').trim()) clauses.push(current);
      current = { clause: c, start: pos, lines: [] };
    }
    if (clean) current.lines.push(clean);
    pos += line.length + 1;
  }
  if (current.lines.join('').trim()) clauses.push(current);

  const fragments = [];
  let pending = null;
  const flush = () => {
    if (pending) fragments.push(pending);
    pending = null;
  };
  const isNumbered = (clause) => clause !== null && /\d/.test(clause);
  for (const c of clauses) {
    if (c.clause === 'содержание') continue; // остатки оглавления
    const body = c.lines.join('\n').replace(/\f/g, '');
    const page = pageAt(markers, c.start);
    if (body.length > maxChars) {
      flush();
      for (const part of splitLong(body, maxChars)) fragments.push({ clause: c.clause, page, text: part });
      continue;
    }
    // Склеиваем только соседние пронумерованные пункты (или вводную часть с первым пунктом);
    // «предисловие» / «введение» — отдельно.
    const canJoin = pending && (isNumbered(c.clause) || c.clause === null) && (isNumbered(pending.clauseTo ?? pending.clause) || pending.clause === null);
    if (canJoin && pending.text.length + body.length + 1 <= maxChars && (pending.text.length < minChars || body.length < minChars)) {
      pending.text += `\n${body}`;
      pending.clauseTo = c.clause;
      continue;
    }
    flush();
    pending = { clause: c.clause, page, text: body };
  }
  flush();
  return fragments.map((f) => ({
    clause: f.clauseTo && f.clauseTo !== f.clause ? `${f.clause ?? 'вводная часть'}–${f.clauseTo}` : (f.clause ?? 'вводная часть'),
    page: f.page,
    text: f.text,
  }));
}

/** Длинный текст → куски до maxChars по границам предложений (или строк). */
function splitLong(text, maxChars) {
  const parts = [];
  let rest = text;
  while (rest.length > maxChars) {
    const window = rest.slice(0, maxChars);
    let cut = Math.max(window.lastIndexOf('.\n'), window.lastIndexOf('. '), window.lastIndexOf(';\n'));
    if (cut < maxChars * 0.5) cut = window.lastIndexOf('\n');
    if (cut < maxChars * 0.3) cut = maxChars - 1;
    parts.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1);
  }
  if (rest.trim()) parts.push(rest.trim());
  return parts;
}

/** Текст для эмбеддинга документа (формат gemini-embedding-2: «title: … | text: …»). */
export function documentEmbeddingText(number, clause, text) {
  return `title: ${number}, п. ${clause} | text: ${text}`;
}

/** Нормировать вектор (длина 1) — тогда косинусная близость = скалярное произведение. */
export function normalize(vec) {
  let s = 0;
  for (const v of vec) s += v * v;
  const n = Math.sqrt(s) || 1;
  return vec.map((v) => v / n);
}

export function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

// ---- какие файлы индексировать (scripts/index-norms.mjs обходит norms-source/ сам) ----

const DOC_PREFIX = /(СП РК EN|СН РК|СП РК|СНиП РК|МСН|МСП|НТП РК)\s*([0-9][0-9A-Za-z.\-]*[0-9A-Za-z])/;

/**
 * Номер документа из имени файла или папки (без года редакции у Еврокодов):
 * «46. НП к СП РК EN 1997-1.pdf» → «СП РК EN 1997-1»; «СН РК 5.01-02-2013.pdf» → «СН РК 5.01-02-2013»;
 * «sp-rk-en-1993-1-1.pdf» → «СП РК EN 1993-1-1»; «sp-rk-2.04-01-2017.pdf» → «СП РК 2.04-01-2017». Не нашли — null.
 */
export function numberFromFileName(name) {
  const base = name.replace(/\.[a-z0-9]+$/i, '');
  const lat = /^(sp|sn)-rk-(en-)?(.+)$/i.exec(base);
  if (lat) return `${lat[1].toLowerCase() === 'sp' ? 'СП' : 'СН'} РК ${lat[2] ? 'EN ' : ''}${lat[3]}`;
  const m = DOC_PREFIX.exec(base.replace(/_/g, ':'));
  if (!m) return null;
  // «1990:2002:A1:2005-2011» (папка) → «1990»; у Еврокода номер части — до двоеточия.
  const num = m[1] === 'СП РК EN' ? m[2].split(':')[0] : m[2];
  return `${m[1]} ${num}`;
}

/** Файл — национальное приложение: имя начинается с «НП» (после номера в архиве вида «46. »). */
export function isAnnexFile(name) {
  return /^(\d+\.\s*)?НП(\s|$)/.test(name);
}

/** Редакция по пути: «изм.30.12.2021» → «изм. 2021», копия с изм. 86 → «изм. 86». */
export function editionOf(path) {
  if (/изм\.?\s*30\.12\.2021|изм\.\s*2021/i.test(path)) return 'изм. 2021';
  if (/изм\.?\s*86|изм86/i.test(path)) return 'изм. 86';
  return null;
}

const EXT_SCORE = { docx: 3, doc: 2, pdf: 1, txt: 0 };

/** Чем выше, тем лучше файл для документа: новая редакция → Word → PDF; файлы из egfntd/ — чуть выше. */
export function fileScore(path) {
  const ext = (path.split('.').pop() ?? '').toLowerCase();
  const edition = editionOf(path);
  return (edition === 'изм. 2021' ? 10 : edition ? 5 : 0) + (EXT_SCORE[ext] ?? -1) + (/egfntd[\/]/.test(path) ? 0.5 : 0);
}
