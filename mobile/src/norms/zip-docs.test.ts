/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { decodeZipName, extractedFileName, pickDocuments } from './zip-docs';

/** Байты CP866 «как их отдаёт распаковщик» — по символу на байт. */
const cp866 = (bytes: number[]) => String.fromCharCode(...bytes);

describe('имена в архивах', () => {
  it('CP866 → русские буквы: 91 8F 20 90 8A = «СП РК»', () => {
    expect(decodeZipName(cp866([0x91, 0x8f, 0x20, 0x90, 0x8a, 0x20, 0x45, 0x4e]))).toBe('СП РК EN');
    expect(decodeZipName(cp866([0x8d, 0x8f, 0x20, 0xaa]))).toBe('НП к');
  });

  it('латиница и уже раскодированный Юникод — без изменений', () => {
    expect(decodeZipName('3.zip')).toBe('3.zip');
    expect(decodeZipName('СП РК EN 1993-1-1.pdf')).toBe('СП РК EN 1993-1-1.pdf');
  });
});

describe('какой документ открыть', () => {
  it('из пары docx + pdf — PDF; основной раньше национального приложения; вложенный архив пропущен', () => {
    const docs = pickDocuments([
      '3.zip',
      cp866([0x34, 0x2e, 0x20, 0x8d, 0x8f, 0x20]) + '1-3 EN 1991-1-3.pdf', // «4. НП 1-3 EN 1991-1-3.pdf»
      cp866([0x34, 0x2e, 0x20, 0x91, 0x8f, 0x20]) + 'EN 1991-1-3.pdf', // «4. СП EN 1991-1-3.pdf»
      'X.docx',
      'X.pdf',
      'folder/',
    ]);
    expect(docs.map((d) => [d.label, d.extension, d.annex])).toEqual([
      ['СП EN 1991-1-3', 'pdf', false],
      ['X', 'pdf', false],
      ['НП 1-3 EN 1991-1-3', 'pdf', true],
    ]);
    // по entry файл достаётся из архива — это исходное имя, не раскодированное
    expect(docs[0].entry.charCodeAt(3)).toBe(0x91);
  });

  it('только Word — открываем Word', () => {
    expect(pickDocuments(['a.doc']).map((d) => d.mimeType)).toEqual(['application/msword']);
    expect(pickDocuments(['a.rar', 'b.txt'])).toEqual([]);
  });

  it('имя временного файла — латиница', () => {
    expect(extractedFileName('sp-rk-en-1993-1-1-2005-2011', 0, 'pdf')).toBe('sp-rk-en-1993-1-1-2005-2011-1.pdf');
  });
});

describe('настоящий архив (fflate, как в приложении)', () => {
  it('упаковали и распаковали: имена и содержимое на месте', () => {
    const zip = zipSync({ 'a.pdf': new TextEncoder().encode('%PDF-1.4 test'), 'a.docx': new Uint8Array([1, 2]) });
    const names: string[] = [];
    unzipSync(zip, { filter: (f) => (names.push(f.name), false) });
    const [doc] = pickDocuments(names);
    expect(doc.extension).toBe('pdf');
    const out = unzipSync(zip, { filter: (f) => f.name === doc.entry });
    expect(new TextDecoder().decode(out[doc.entry]).startsWith('%PDF')).toBe(true);
  });

  it('архивы с сайта ЕГФНТД (если скачаны в norms-source): русские имена читаются', () => {
    const dir = join(__dirname, '..', '..', '..', 'norms-source', 'egfntd');
    let zips: string[] = [];
    try {
      zips = readdirSync(dir).filter((f) => f.endsWith('.zip'));
    } catch {
      return; // на другом компьютере архивов может не быть
    }
    for (const z of zips.slice(0, 4)) {
      const names: string[] = [];
      unzipSync(new Uint8Array(readFileSync(join(dir, z))), { filter: (f) => (names.push(f.name), false) });
      const docs = pickDocuments(names);
      expect(docs.length, z).toBeGreaterThan(0);
      for (const d of docs) expect(d.label, z).toMatch(/[А-Яа-я]|EN/);
    }
  });
});
