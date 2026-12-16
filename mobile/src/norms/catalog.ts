/**
 * Каталог норм для вкладки «Нормы»:
 *  - нормы (СН, СП, СП EN, СНиП, МСН, МСП, НТП) — из data/norms/egfntd-catalog.json, его собирает
 *    scripts/import-egfntd.mjs со страницы ЕГФНТД (new-shop.ksm.kz);
 *  - ГОСТы — из старого data/norms/norms-catalog.json (в ЕГФНТД их нет).
 * Разделение «Нормы / ГОСТы», фильтр по специальности и поиск. Сами JSON здесь не меняются.
 * Чистые функции без React — их проверяют тесты.
 */

// Относительный путь, а не '@/': так файл понимают и приложение, и тесты (Vitest).
import egfntdJson from '../data/norms/egfntd-catalog.json';
import catalogJson from '../data/norms/norms-catalog.json';
import { SCHOOLS } from '../data/schools';

export interface NormSection {
  id: string;
  name: string;
}

/** Файл документа на сайте ЕГФНТД (проверен HEAD-запросом при сборке каталога). */
export interface NormFile {
  url: string;
  /** Ссылка рабочая (ответ 2xx и это файл, а не страница ошибки). */
  working: boolean;
  /** Код ответа сайта при проверке (0 — сайт не ответил). */
  httpStatus?: number;
  /** pdf, zip, doc, docx, rar. */
  type: string;
  bytes: number | null;
}

export interface NormDocument {
  id: string;
  number: string;
  title: string;
  section: string;
  /** Коды специальностей из meta.specialtyCodes; 'all' — для всех. */
  specialties: string[];
  /** 'размещён в ЕГФНТД' (новый каталог), 'действует' или 'проверить' (старый). */
  status: string;
  inForceFrom?: string;
  note?: string;
  source: string;
  // ---- только у документов из ЕГФНТД ----
  /** Подгруппа по номеру: '2.04', 'EN 1993', 'НТП'. */
  subgroup?: string;
  /** Год редакции из номера. */
  edition?: number | null;
  file?: NormFile;
  /** Национальные приложения (отдельные файлы). */
  annexes?: NormFile[];
  /** Раздел страницы ЕГФНТД, где документ размещён. */
  siteSection?: string;
  /** Дата проверки ссылки, ГГГГ-ММ-ДД. */
  checked?: string;
  /** Обозначение ровно как на сайте, если номер пришлось поправить. */
  siteCode?: string;
}

export interface NormsCatalog {
  meta: {
    title: string;
    compiled: string;
    officialSource: string;
    statusRule: string;
    specialtyCodes: Record<string, string>;
    note?: string;
  };
  sections: NormSection[];
  documents: NormDocument[];
}

/** Старый каталог (40 документов, составлен вручную 2026-11-21). Из него берём только ГОСТы. */
export const LEGACY_CATALOG = catalogJson as NormsCatalog;

/** Формат data/norms/egfntd-catalog.json (см. scripts/import-egfntd.mjs). */
export interface EgfntdCatalog {
  meta: {
    title: string;
    source: string;
    checked: string;
    statusLabel: string;
    statusRule: string;
    sections: { id: string; title: string }[];
    groups: { id: string; name: string }[];
    specialtyCodes: Record<string, string>;
  };
  documents: {
    id: string;
    number: string;
    title: string;
    siteSection: string;
    group: string;
    subgroup: string;
    edition: number | null;
    specialties: string[];
    status: string;
    file: NormFile;
    annexes: NormFile[];
    checked: string;
    siteCode?: string;
  }[];
}

export const EGFNTD_CATALOG = egfntdJson as EgfntdCatalog;

export const PLACED_STATUS = 'размещён в ЕГФНТД';

/** Нормы из ЕГФНТД + ГОСТы из старого каталога. Разделы норм — группы по номеру. */
export function buildCatalog(egfntd: EgfntdCatalog, legacy: NormsCatalog): NormsCatalog {
  const siteSections = new Map(egfntd.meta.sections.map((s) => [s.id, s.title]));
  const gosts = legacy.documents.filter(isGost);
  const gostSections = legacy.sections.filter((s) => gosts.some((d) => d.section === s.id));
  return {
    meta: {
      title: egfntd.meta.title,
      compiled: egfntd.meta.checked,
      officialSource: egfntd.meta.source,
      statusRule: egfntd.meta.statusRule,
      specialtyCodes: legacy.meta.specialtyCodes,
    },
    sections: [...egfntd.meta.groups.map((g) => ({ id: `g-${g.id}`, name: g.name })), ...gostSections],
    documents: [
      ...egfntd.documents.map(
        (d): NormDocument => ({
          id: d.id,
          number: d.number,
          title: d.title,
          section: `g-${d.group}`,
          specialties: d.specialties,
          status: d.status,
          source: d.file.url,
          subgroup: d.subgroup,
          edition: d.edition,
          file: d.file,
          annexes: d.annexes,
          siteSection: siteSections.get(d.siteSection) ?? d.siteSection,
          checked: d.checked,
          ...(d.siteCode ? { siteCode: d.siteCode } : {}),
        }),
      ),
      ...gosts,
    ],
  };
}

export const CATALOG = buildCatalog(EGFNTD_CATALOG, LEGACY_CATALOG);

export type NormsKind = 'norms' | 'gost';

export const NORMS_KIND_LABELS: Record<NormsKind, string> = {
  norms: 'Нормы (СП, СН)',
  gost: 'ГОСТы',
};

/** ГОСТ — документ, номер которого начинается с «ГОСТ». Остальное (СП, СН, МСН) — нормы. */
export function isGost(doc: Pick<NormDocument, 'number'>): boolean {
  return doc.number.trim().toUpperCase().startsWith('ГОСТ');
}

export function isInForce(doc: Pick<NormDocument, 'status'>): boolean {
  return doc.status === 'действует';
}

export function isPlaced(doc: Pick<NormDocument, 'status'>): boolean {
  return doc.status === PLACED_STATUS;
}

/** Подпись статуса: «размещён в ЕГФНТД», «действует» или «статус уточняется» (для «проверить»). */
export function statusLabel(doc: Pick<NormDocument, 'status'>): string {
  if (isPlaced(doc)) return PLACED_STATUS;
  return isInForce(doc) ? 'действует' : 'статус уточняется';
}

/** Файл на сайте недоступен (ссылка битая при последней проверке). */
export function isFileBroken(doc: Pick<NormDocument, 'file'>): boolean {
  return doc.file !== undefined && !doc.file.working;
}

const FILE_TYPE_LABELS: Record<string, string> = { pdf: 'PDF', zip: 'архив ZIP', rar: 'архив RAR', doc: 'Word', docx: 'Word' };

/** «PDF, 3,2 МБ», «архив ZIP, 850 КБ». */
export function fileLabel(file: Pick<NormFile, 'type' | 'bytes'>): string {
  const type = FILE_TYPE_LABELS[file.type] ?? file.type.toUpperCase();
  if (file.bytes == null) return type;
  const size =
    file.bytes < 1024 * 1024
      ? `${Math.max(1, Math.round(file.bytes / 1024))} КБ`
      : `${(file.bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
  return `${type}, ${size}`;
}

// ---- редакции: сравнение номеров (как в scripts/egfntd-lib.mjs) ----

/** Номер без года редакции: «СН РК 2.04-01-2011» → «СН РК 2.04-01»; Еврокоды — до первого «:». */
export function baseNumber(number: string): string {
  const en = /^(СП РК EN [^:]+)/.exec(number);
  if (en) return en[1].trim();
  return number
    .replace(/\*+$/, '')
    .replace(/:\s*[\d/]+$/, '')
    .replace(/-(19|20)\d\d$/, '')
    .trim();
}

/** Год редакции: последний год в номере, иначе null. */
export function editionYear(number: string): number | null {
  const years = [...number.matchAll(/(19|20)\d\d/g)].map((m) => Number(m[0]));
  return years.length ? years[years.length - 1] : null;
}

/**
 * Документ каталога для номера (например, из старого каталога): тот же номер (без «*»),
 * иначе самая новая редакция того же номера. Нет такого номера — undefined.
 */
export function findByNumber(catalog: NormsCatalog, number: string): NormDocument | undefined {
  const clean = number.replace(/\*+$/, '');
  const exact = catalog.documents.find((d) => d.number.replace(/\*+$/, '') === clean);
  if (exact) return exact;
  const base = baseNumber(number);
  return catalog.documents
    .filter((d) => baseNumber(d.number) === base)
    .sort((a, b) => (editionYear(b.number) ?? 0) - (editionYear(a.number) ?? 0))[0];
}

/**
 * Документ нужен школе: у него код 'all' или один из кодов школы.
 * codes = null — фильтр выключен («Все специальности»).
 */
export function matchesCodes(doc: Pick<NormDocument, 'specialties'>, codes: readonly string[] | null): boolean {
  if (codes === null) return true;
  return doc.specialties.includes('all') || doc.specialties.some((c) => codes.includes(c));
}

/** Есть ли в каталоге документы именно для этих кодов (не считая общих all). */
export function hasOwnDocuments(catalog: NormsCatalog, codes: readonly string[]): boolean {
  return catalog.documents.some((d) => d.specialties.some((c) => c !== 'all' && codes.includes(c)));
}

/** Для поиска: нижний регистр, ё → е, лишние пробелы убраны. */
export function normalizeForSearch(text: string): string {
  return text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}

/** Каждое слово запроса должно найтись в номере или названии. Пустой запрос — подходит всё. */
export function matchesQuery(doc: Pick<NormDocument, 'number' | 'title'>, query: string): boolean {
  const words = normalizeForSearch(query).split(' ').filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalizeForSearch(`${doc.number} ${doc.title}`);
  return words.every((w) => haystack.includes(w));
}

export interface NormsFilter {
  kind: NormsKind;
  /** Коды специальностей школы (см. normCodesForSchool) или null — все специальности. */
  codes: readonly string[] | null;
  query: string;
}

/** Группа документов в списке (раздел каталога или подгруппа ГОСТов). */
export interface DocGroup {
  id: string;
  name: string;
  documents: NormDocument[];
}

/**
 * Подгруппы ГОСТов — по номеру документа, JSON не меняется:
 * сортамент (раздел «gost»), СПДС (ГОСТ 21.xxx), ЕСКД (ГОСТ 2.xxx), остальные.
 */
export const GOST_GROUPS = [
  { id: 'gost-rolled', name: 'Сортамент и прокат' },
  { id: 'gost-spds', name: 'СПДС — строительная документация (ГОСТ 21.xxx)' },
  { id: 'gost-eskd', name: 'ЕСКД — общие правила чертежей (ГОСТ 2.xxx)' },
  { id: 'gost-other', name: 'Другие ГОСТы' },
] as const;

export function gostGroupId(doc: Pick<NormDocument, 'number' | 'section'>): string {
  if (doc.section === 'gost') return 'gost-rolled';
  const number = doc.number.trim().toUpperCase();
  if (/^ГОСТ\s+21\./.test(number)) return 'gost-spds';
  if (/^ГОСТ\s+2\./.test(number)) return 'gost-eskd';
  return 'gost-other';
}

/** Документы по фильтру (без учёта «Нормы / ГОСТы»). */
function filterDocs(catalog: NormsCatalog, filter: Omit<NormsFilter, 'kind'>): NormDocument[] {
  return catalog.documents.filter(
    (d) => matchesCodes(d, filter.codes) && matchesQuery(d, filter.query),
  );
}

/** Сколько документов найдётся в «Нормах» и в «ГОСТах» при текущем фильтре — для подписей на переключателе. */
export function countByKind(
  catalog: NormsCatalog,
  filter: Omit<NormsFilter, 'kind'>,
): Record<NormsKind, number> {
  const docs = filterDocs(catalog, filter);
  const gost = docs.filter(isGost).length;
  return { norms: docs.length - gost, gost };
}

/**
 * Документы по фильтру, сгруппированные: нормы — по разделам каталога,
 * ГОСТы — по подгруппам GOST_GROUPS. Порядок фиксированный, пустые группы убраны.
 */
export function filterAndGroup(catalog: NormsCatalog, filter: NormsFilter): DocGroup[] {
  const docs = filterDocs(catalog, filter).filter((d) => (filter.kind === 'gost') === isGost(d));

  const groups: DocGroup[] =
    filter.kind === 'gost'
      ? GOST_GROUPS.map((g) => ({
          id: g.id,
          name: g.name,
          documents: docs.filter((d) => gostGroupId(d) === g.id),
        }))
      : catalog.sections.map((s) => ({
          id: s.id,
          name: s.name,
          documents: docs.filter((d) => d.section === s.id),
        }));

  return groups.filter((g) => g.documents.length > 0);
}

/** Нормы одной школы в блоке «Дополнительно». */
export interface SchoolBlock {
  /** Код школы (construction, engineering…). */
  code: string;
  /** «Школа строительства»… */
  name: string;
  groups: DocGroup[];
  count: number;
}

/**
 * Раздел «Нормы» без скрытия: сверху — документы своей школы и общие (all), ниже —
 * остальные по школам (коды специальностей привязаны к школам в data/schools.ts).
 * Выбор школы меняет только порядок, документ не пропадает.
 * Документ с кодами нескольких школ попадает в каждую из них (кроме уже показанных сверху).
 */
export function splitBySchool(
  catalog: NormsCatalog,
  filter: { kind: NormsKind; schoolId: string; query: string },
): { mine: DocGroup[]; extra: SchoolBlock[] } {
  const myCodes = SCHOOLS.find((s) => s.id === filter.schoolId)?.normCodes ?? [];
  const mine = filterAndGroup(catalog, { kind: filter.kind, codes: myCodes, query: filter.query });
  const shown = new Set(mine.flatMap((g) => g.documents.map((d) => d.id)));
  const rest: NormsCatalog = { ...catalog, documents: catalog.documents.filter((d) => !shown.has(d.id)) };
  const extra = SCHOOLS.filter((s) => s.id !== filter.schoolId)
    .map((s) => {
      const groups = filterAndGroup(rest, { kind: filter.kind, codes: s.normCodes, query: filter.query });
      return { code: s.id, name: s.name, groups, count: groups.reduce((n, g) => n + g.documents.length, 0) };
    })
    .filter((b) => b.count > 0);
  return { mine, extra };
}

/**
 * Адрес для браузера: русские буквы и пробелы в ссылке кодируются (%D0%A1…),
 * уже закодированные ссылки не трогаем, чтобы не закодировать «%» второй раз.
 */
export function browserUrl(url: string): string {
  const trimmed = url.trim();
  return /[^\x21-\x7E]/.test(trimmed) ? encodeURI(trimmed) : trimmed;
}

/**
 * Готовый к открытию адрес или null, если ссылка записана с ошибкой:
 * не http/https, нет домена с точкой или после кодирования остались недопустимые символы.
 */
export function toOpenableUrl(url: string): string | null {
  let encoded: string;
  try {
    encoded = browserUrl(url);
  } catch {
    return null; // encodeURI не смог закодировать (битые символы)
  }
  const match = /^https?:\/\/([^/?#\s]+)(?:[/?#][\x21-\x7E]*)?$/i.exec(encoded);
  if (!match) return null;
  const host = match[1];
  if (!/^[a-z0-9.-]+(?::\d+)?$/i.test(host) || !host.includes('.')) return null;
  return encoded;
}

/** Название сайта для подписи на кнопке: 'https://www.gov.kz/uploads/…' → 'gov.kz'. */
export function siteName(url: string): string {
  const host = /^https?:\/\/([^/?#]+)/i.exec(url.trim())?.[1];
  return host ? host.replace(/^www\./i, '') : url;
}

export function findDocument(catalog: NormsCatalog, id: string): NormDocument | undefined {
  return catalog.documents.find((d) => d.id === id);
}

export function sectionName(catalog: NormsCatalog, sectionId: string): string {
  return catalog.sections.find((s) => s.id === sectionId)?.name ?? sectionId;
}

/** Коды специальностей → подписи: ['rpzs', 'arch'] → 'РПЗС, Архитектура'. */
export function specialtiesLabel(catalog: NormsCatalog, codes: readonly string[]): string {
  return codes.map((c) => catalog.meta.specialtyCodes[c] ?? c).join(', ');
}
