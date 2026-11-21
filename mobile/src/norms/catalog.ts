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

/** Документ нужен специальности: в списке есть её код или 'all'. specialty = null — все. */
export function matchesSpecialty(doc: Pick<NormDocument, 'specialties'>, specialty: string | null): boolean {
  if (specialty === null) return true;
  return doc.specialties.includes('all') || doc.specialties.includes(specialty);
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
  /** Код специальности или null — все специальности. */
  specialty: string | null;
  query: string;
}

export interface SectionGroup {
  section: NormSection;
  documents: NormDocument[];
}

/** Документы по фильтру, сгруппированные по разделам в порядке каталога. Пустые разделы убраны. */
export function filterAndGroup(catalog: NormsCatalog, filter: NormsFilter): SectionGroup[] {
  const docs = catalog.documents.filter(
    (d) =>
      (filter.kind === 'gost') === isGost(d) &&
      matchesSpecialty(d, filter.specialty) &&
      matchesQuery(d, filter.query),
  );
  return catalog.sections
    .map((section) => ({ section, documents: docs.filter((d) => d.section === section.id) }))
    .filter((g) => g.documents.length > 0);
}

/**
 * Адрес для браузера: русские буквы и пробелы в ссылке кодируются (%D0%A1…),
 * уже закодированные ссылки не трогаем, чтобы не закодировать «%» второй раз.
 */
export function browserUrl(url: string): string {
  return /[^\x21-\x7E]/.test(url) ? encodeURI(url) : url;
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
