/**
 * Индекс норм в памяти: фрагменты по пунктам + векторы (их заранее считает scripts/index-norms.mjs).
 * Поиск — косинусная близость (векторы нормированы, поэтому это скалярное произведение), только
 * внутри одного документа. Отдельная векторная база не нужна.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface NormFragment {
  docId: string;
  number: string;
  /** main — сам документ, na — национальное приложение. */
  part: 'main' | 'na';
  edition: string | null;
  /** Номер пункта: «6.2.3», «3.1–3.5», «НП 2.1», «вводная часть», «предисловие». */
  clause: string;
  /** Страница PDF (только для документов из PDF). */
  page: number | null;
  text: string;
}

export interface IndexedDocument {
  docId: string;
  number: string;
  title: string;
  fragments: number;
}

export interface NormsIndex {
  model: string;
  dims: number;
  built: string;
  documents: IndexedDocument[];
  fragments: NormFragment[];
  /** Векторы подряд: fragments.length × dims. */
  vectors: Float32Array;
}

export const INDEX_DIR = join(import.meta.dirname, '..', 'data', 'norms-index');

/** Прочитать индекс с диска; нет файлов — null (функции ИИ по нормам выключены). */
export function loadNormsIndex(dir: string = INDEX_DIR): NormsIndex | null {
  const jsonPath = join(dir, 'index.json');
  const vecPath = join(dir, 'vectors.f32');
  if (!existsSync(jsonPath) || !existsSync(vecPath)) return null;
  const meta = JSON.parse(readFileSync(jsonPath, 'utf8')) as Omit<NormsIndex, 'vectors'>;
  const buf = readFileSync(vecPath);
  const vectors = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  if (vectors.length !== meta.fragments.length * meta.dims) {
    throw new Error('Индекс норм повреждён: число векторов не совпадает с числом фрагментов. Запустите npm run index:norms.');
  }
  return { ...meta, vectors };
}

export interface SearchHit {
  fragment: NormFragment;
  score: number;
}

/** k самых близких к вопросу фрагментов одного документа. */
export function searchDocument(index: NormsIndex, docId: string, query: readonly number[], k = 6): SearchHit[] {
  const hits: SearchHit[] = [];
  const { dims, vectors, fragments } = index;
  for (let i = 0; i < fragments.length; i++) {
    if (fragments[i].docId !== docId) continue;
    let s = 0;
    const off = i * dims;
    for (let d = 0; d < dims; d++) s += vectors[off + d] * query[d];
    hits.push({ fragment: fragments[i], score: s });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, k);
}

/**
 * Фрагменты для пересказа: начало документа (область применения, назначение) + заголовки разделов.
 * Возвращает текст до maxChars и список заголовков.
 */
export function summaryMaterial(index: NormsIndex, docId: string, maxChars = 12_000): { intro: NormFragment[]; headings: string[] } {
  const docFrags = index.fragments.filter((f) => f.docId === docId && f.part === 'main');
  const all = docFrags.length ? docFrags : index.fragments.filter((f) => f.docId === docId);
  // Начало: «вводная часть» и разделы 1–2 (обычно «Область применения», «Нормативные ссылки»), без предисловия Еврокода.
  const intro: NormFragment[] = [];
  let used = 0;
  for (const f of all) {
    if (/предисловие/i.test(f.clause)) continue;
    if (!/^(вводная часть|[12](\.|–|$))/.test(f.clause)) continue;
    if (used + f.text.length > maxChars / 2) break;
    intro.push(f);
    used += f.text.length;
  }
  // Заголовки разделов: первая строка фрагментов с пунктами вида «5» или «5.2».
  const headings: string[] = [];
  const seen = new Set<string>();
  for (const f of all) {
    const first = f.text.split('\n')[0].trim();
    const m = /^(\d{1,2}(?:\.\d{1,2})?|[A-ZА-ЯЁ]{1,2}\.\d{1,2})\.?\s+(.{3,120})$/.exec(first);
    if (!m || seen.has(m[1])) continue;
    seen.add(m[1]);
    headings.push(`${m[1]} ${m[2]}`);
    if (headings.join('\n').length > maxChars / 2) break;
  }
  return { intro, headings };
}
