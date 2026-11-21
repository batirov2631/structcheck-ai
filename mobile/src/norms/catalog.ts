/**
 * Каталог норм из data/norms/norms-catalog.json: типы, разделение «Нормы / ГОСТы»,
 * фильтр по специальности и поиск. Сам JSON здесь не меняется.
 * Чистые функции без React — их проверяют тесты.
 */

// Относительный путь, а не '@/': так файл понимают и приложение, и тесты (Vitest).
import catalogJson from '../data/norms/norms-catalog.json';

export interface NormSection {
  id: string;
  name: string;
}

export interface NormDocument {
  id: string;
  number: string;
  title: string;
  section: string;
  /** Коды специальностей из meta.specialtyCodes; 'all' — для всех. */
  specialties: string[];
  /** 'действует' или 'проверить'. */
  status: string;
  inForceFrom?: string;
  note?: string;
  source: string;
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

export const CATALOG = catalogJson as NormsCatalog;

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

/** Подпись статуса: «действует» или «статус уточняется» (для «проверить»). */
export function statusLabel(doc: Pick<NormDocument, 'status'>): string {
  return isInForce(doc) ? 'действует' : 'статус уточняется';
}

/**
 * Документ нужен группе: у него код 'all' или один из кодов группы.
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
  /** Коды специальностей группы (см. normCodesForGroup) или null — все специальности. */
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
