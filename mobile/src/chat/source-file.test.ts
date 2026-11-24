import { describe, expect, it } from 'vitest';

import { CATALOG, type NormDocument, type NormsCatalog } from '../norms/catalog';
import { sourceFile } from './source-file';

const file = (url: string, working = true) => ({ url, working, type: 'pdf', bytes: 1000 });
const doc = (over: Partial<NormDocument>): NormDocument => ({
  id: 'd1',
  number: 'СП РК EN 1993-1-1:2005/2011',
  title: 'Сталь',
  section: 's',
  specialties: ['all'],
  status: 'размещён в ЕГФНТД',
  source: 'https://example.kz/page',
  ...over,
});
const catalog = (d: NormDocument): NormsCatalog => ({ ...CATALOG, documents: [d] });

describe('«Открыть документ» для источника ИИ-чата', () => {
  it('основной текст → основной файл', () => {
    const r = sourceFile(catalog(doc({ file: file('https://x/main.pdf') })), { docId: 'd1', number: '', part: 'main' });
    expect(r.kind === 'file' && r.file.url).toBe('https://x/main.pdf');
  });

  it('национальное приложение → файл НП; отдельного НП нет → основной файл', () => {
    const withNa = doc({ file: file('https://x/main.pdf'), annexes: [file('https://x/na.pdf')] });
    const r = sourceFile(catalog(withNa), { docId: 'd1', number: '', part: 'na' });
    expect(r.kind === 'file' && [r.file.url, r.title, r.fileId]).toEqual(['https://x/na.pdf', 'НП к СП РК EN 1993-1-1:2005/2011', 'd1-np1']);
    const noNa = sourceFile(catalog(doc({ file: file('https://x/main.pdf') })), { docId: 'd1', number: '', part: 'na' });
    expect(noNa.kind === 'file' && noNa.file.url).toBe('https://x/main.pdf');
  });

  it('битая ссылка → «недоступен»; нет файла → страница; нет документа → missing', () => {
    expect(sourceFile(catalog(doc({ file: file('https://x/a.pdf', false) })), { docId: 'd1', number: '', part: 'main' }).kind).toBe('broken');
    expect(sourceFile(catalog(doc({})), { docId: 'd1', number: '', part: 'main' }).kind).toBe('page');
    expect(sourceFile(catalog(doc({})), { docId: 'nope', number: 'СН РК 0.00', part: 'main' }).kind).toBe('missing');
  });

  it('id не совпал — ищем по номеру', () => {
    const r = sourceFile(catalog(doc({ file: file('https://x/main.pdf') })), { docId: 'old-id', number: 'СП РК EN 1993-1-1:2005/2011', part: 'main' });
    expect(r.kind).toBe('file');
  });

  it('все документы из индекса норм есть в каталоге приложения', () => {
    const indexed = [
      'sp-rk-en-1990-2002-a1-2005-2011',
      'sp-rk-en-1991-1-1-2002-2011',
      'sp-rk-en-1991-1-3-2004-2011',
      'sp-rk-en-1993-1-1-2005-2011',
      'sp-rk-en-1993-1-8-2005-2011',
      'sn-rk-5-03-07-2013',
      'sn-rk-5-01-02-2013',
      'sp-rk-5-01-102-2013',
      'sp-rk-5-01-103-2013',
    ];
    for (const id of indexed) expect(sourceFile(CATALOG, { docId: id, number: '', part: 'main' }).kind, id).not.toBe('missing');
  });
});
