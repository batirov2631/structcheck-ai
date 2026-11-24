/**
 * Индекс норм в памяти: фрагменты по пунктам + векторы (их заранее считает scripts/index-norms.mjs).
 * Поиск — косинусная близость (векторы нормированы, поэтому это скалярное произведение) по всем
 * документам. Отдельная векторная база не нужна.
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

/** Прочитать индекс с диска; нет файлов — null (поиск по нормам недоступен). */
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

/** k самых близких к вопросу фрагментов по всем документам; слабее minScore — отбрасываем. */
export function searchNorms(index: NormsIndex, query: readonly number[], k = 5, minScore = 0): SearchHit[] {
  const { dims, vectors, fragments } = index;
  const hits: SearchHit[] = [];
  for (let i = 0; i < fragments.length; i++) {
    let s = 0;
    const off = i * dims;
    for (let d = 0; d < dims; d++) s += vectors[off + d] * query[d];
    if (s >= minScore) hits.push({ fragment: fragments[i], score: s });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, k);
}

/** Название документа для подписи источника. */
export function documentTitle(index: NormsIndex, docId: string): string {
  return index.documents.find((d) => d.docId === docId)?.title ?? '';
}
