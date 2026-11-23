/**
 * Документы внутри ZIP-архива с сайта ЕГФНТД (так выложены, например, Еврокоды).
 * iPhone не открывает ZIP сам, поэтому приложение достаёт из архива PDF (или Word) и показывает его.
 * Чистые функции — их проверяют тесты.
 */

/** CP866 (DOS) — в ней записаны русские имена файлов в архивах сайта: 0x80…0xFF → символ. */
const CP866_HIGH =
  'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмноп' +
  '░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀' +
  'рстуфхцчшщъыьэюяЁёЄєЇїЎў°∙·√№¤■ ';

/**
 * Имя файла из архива. Если архив не пометил имя как UTF-8, распаковщик отдаёт байты как есть
 * (каждый символ = байт 0…255) — тогда перекодируем из CP866. Имя уже в Юникоде — не трогаем.
 */
export function decodeZipName(name: string): string {
  const codes = [...name].map((c) => c.charCodeAt(0));
  if (codes.some((c) => c > 0xff) || !codes.some((c) => c >= 0x80)) return name;
  return codes.map((c) => (c < 0x80 ? String.fromCharCode(c) : CP866_HIGH[c - 0x80])).join('');
}

const DOC_TYPES: Record<string, { mimeType: string; rank: number }> = {
  pdf: { mimeType: 'application/pdf', rank: 0 },
  docx: { mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', rank: 1 },
  doc: { mimeType: 'application/msword', rank: 2 },
};

export interface ZipDocument {
  /** Имя в архиве (как его отдал распаковщик — по нему и достаём файл). */
  entry: string;
  /** Понятная подпись: «СП РК EN 1993-1-1 (изм.30.12.2021_126-НК)». */
  label: string;
  extension: string;
  mimeType: string;
  /** Национальное приложение («НП …»). */
  annex: boolean;
}

/**
 * Какие документы есть в архиве: у каждого документа одна версия — PDF, если есть, иначе Word.
 * Сначала основной документ, потом национальное приложение. Вложенные архивы и папки пропускаем.
 */
export function pickDocuments(entryNames: readonly string[]): ZipDocument[] {
  const best = new Map<string, ZipDocument & { rank: number }>();
  for (const entry of entryNames) {
    if (entry.endsWith('/')) continue;
    const decoded = decodeZipName(entry);
    const file = decoded.split('/').pop() ?? decoded;
    const m = /^(.*)\.([a-z0-9]+)$/i.exec(file);
    if (!m) continue;
    const ext = m[2].toLowerCase();
    const type = DOC_TYPES[ext];
    if (!type) continue;
    // «46. СП РК EN 1997-1» → «СП РК EN 1997-1»
    const label = m[1].replace(/^\d+\.\s*/, '').trim();
    const key = label.toLowerCase();
    const prev = best.get(key);
    if (prev && prev.rank <= type.rank) continue;
    best.set(key, { entry, label, extension: ext, mimeType: type.mimeType, annex: /^НП(\s|$)/i.test(label) /* \b в JS не работает с кириллицей */, rank: type.rank });
  }
  return [...best.values()]
    // Порядок как в архиве, только национальные приложения — в конце.
    .sort((a, b) => Number(a.annex) - Number(b.annex))
    .map(({ rank: _rank, ...doc }) => doc);
}

/** Имя файла для временной папки (латиница): «sp-rk-en-1993-1-1-2005-2011-1.pdf». */
export function extractedFileName(fileId: string, index: number, extension: string): string {
  return `${fileId.replace(/[^a-z0-9.-]/gi, '-')}-${index + 1}.${extension}`;
}
