/**
 * Официальный файл для источника ответа ИИ-чата («Открыть документ»).
 * Источник знает id документа в каталоге и часть: основной текст или национальное приложение (НП).
 */

import { findByNumber, findDocument, type NormDocument, type NormFile, type NormsCatalog } from '../norms/catalog';
import type { ChatSource } from './client';

export type SourceFile =
  /** Есть рабочий файл: открыть его. */
  | { kind: 'file'; doc: NormDocument; file: NormFile; title: string; fileId: string }
  /** Документ в каталоге есть, но файла нет — открыть страницу источника (doc.source). */
  | { kind: 'page'; doc: NormDocument; url: string; title: string; fileId: string }
  /** Файл на сайте не открывается (проверка ссылки при сборке каталога). */
  | { kind: 'broken'; doc: NormDocument }
  /** Документа нет в каталоге. */
  | { kind: 'missing' };

export function sourceFile(catalog: NormsCatalog, source: Pick<ChatSource, 'docId' | 'number' | 'part'>): SourceFile {
  const doc = (source.docId && findDocument(catalog, source.docId)) || (source.number ? findByNumber(catalog, source.number) : undefined);
  if (!doc) return { kind: 'missing' };

  // НП лежит отдельным файлом — открываем его; нет отдельного — основной файл (НП бывает внутри него).
  if (source.part === 'na') {
    const annex = doc.annexes?.find((a) => a.working);
    if (annex) {
      const i = doc.annexes!.indexOf(annex);
      return { kind: 'file', doc, file: annex, title: `НП к ${doc.number}`, fileId: `${doc.id}-np${i + 1}` };
    }
  }

  if (!doc.file) return { kind: 'page', doc, url: doc.source, title: doc.number, fileId: doc.id };
  if (!doc.file.working) return { kind: 'broken', doc };
  return { kind: 'file', doc, file: doc.file, title: doc.number, fileId: doc.id };
}
