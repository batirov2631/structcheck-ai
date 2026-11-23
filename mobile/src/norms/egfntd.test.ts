// Новый каталог (ЕГФНТД + ГОСТы из старого) и перенос избранного.
import { describe, expect, it } from 'vitest';

import { normCodesForGroup } from '../profile/groups';
import {
  baseNumber,
  CATALOG,
  EGFNTD_CATALOG,
  editionYear,
  fileLabel,
  filterAndGroup,
  findByNumber,
  isFileBroken,
  isGost,
  LEGACY_CATALOG,
  PLACED_STATUS,
  statusLabel,
  toOpenableUrl,
} from './catalog';
import { migrateFavorites } from './favorites';

const docs = CATALOG.documents;

describe('новый каталог', () => {
  it('все нормы из ЕГФНТД + 10 ГОСТов из старого каталога; id не повторяются', () => {
    expect(EGFNTD_CATALOG.documents.length).toBeGreaterThan(500);
    expect(docs.filter(isGost)).toHaveLength(10);
    expect(docs.length).toBe(EGFNTD_CATALOG.documents.length + 10);
    expect(new Set(docs.map((d) => d.id)).size).toBe(docs.length);
  });

  it('у норм статус «размещён в ЕГФНТД» — не «действует»', () => {
    for (const d of docs.filter((x) => !isGost(x))) {
      expect(d.status).toBe(PLACED_STATUS);
      expect(statusLabel(d)).toBe(PLACED_STATUS);
    }
  });

  it('у каждой нормы: ссылка на сайт ksm.kz, тип и дата проверки; рабочих большинство', () => {
    for (const d of docs.filter((x) => !isGost(x))) {
      expect(d.file?.url, d.number).toMatch(/^https:\/\/new-shop\.ksm\.kz\//);
      expect(toOpenableUrl(d.file!.url), d.number).not.toBeNull();
      expect(['pdf', 'zip', 'rar', 'doc', 'docx']).toContain(d.file!.type);
      expect(d.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    const broken = docs.filter(isFileBroken);
    expect(broken.length).toBeGreaterThan(0);
    expect(broken.length).toBeLessThan(30);
  });

  it('разделы: группы по номеру, затем ГОСТы; каждый документ — в существующем разделе', () => {
    const sections = new Set(CATALOG.sections.map((s) => s.id));
    for (const d of docs) expect(sections.has(d.section), d.number).toBe(true);
    expect(CATALOG.sections[0].id).toBe('g-1');
  });

  it('РПЗС видит СП РК EN 1993-1-1, группу 5 и общие; не видит группу 4 (ТГВ)', () => {
    const mine = filterAndGroup(CATALOG, { kind: 'norms', codes: normCodesForGroup('rpzs'), query: '' }).flatMap((g) => g.documents);
    expect(mine.some((d) => d.number.startsWith('СП РК EN 1993-1-1'))).toBe(true);
    expect(mine.some((d) => d.subgroup?.startsWith('5.'))).toBe(true);
    expect(mine.some((d) => d.subgroup?.startsWith('4.'))).toBe(false);
  });

  it('поиск по номеру находит документ', () => {
    const found = filterAndGroup(CATALOG, { kind: 'norms', codes: null, query: '2.04-01-2017' }).flatMap((g) => g.documents);
    expect(found.map((d) => d.number)).toContain('СП РК 2.04-01-2017');
  });

  it('подпись файла', () => {
    expect(fileLabel({ type: 'pdf', bytes: 3.2 * 1024 * 1024 })).toBe('PDF, 3,2 МБ');
    expect(fileLabel({ type: 'zip', bytes: 850 * 1024 })).toBe('архив ZIP, 850 КБ');
    expect(fileLabel({ type: 'doc', bytes: null })).toBe('Word');
  });
});

describe('редакции и перенос избранного', () => {
  it('номер без года: «*» и запись Еврокода не мешают', () => {
    expect(baseNumber('СП РК 2.03-30-2017*')).toBe(baseNumber('СП РК 2.03-30-2017'));
    expect(baseNumber('СП РК EN 1990:2002+A1:2005/2011')).toBe(baseNumber('СП РК EN 1990:2002:A1:2005/2011'));
    expect(editionYear('СН РК 3.02-01-2023')).toBe(2023);
  });

  it('тот же номер; без «*»; иначе самая новая редакция', () => {
    expect(findByNumber(CATALOG, 'СН РК 2.04-07-2022')?.number).toBe('СН РК 2.04-07-2022');
    expect(findByNumber(CATALOG, 'СП РК 2.03-30-2017*')?.number).toBe('СП РК 2.03-30-2017');
    expect(findByNumber(CATALOG, 'СН РК 3.02-01-2018')?.number).toBe('СН РК 3.02-01-2023');
    expect(findByNumber(CATALOG, 'СН РК 9.99-99-2099')).toBeUndefined();
  });

  it('избранное: старые id → новые по номеру; ГОСТы — как были; документа нет — убираем', () => {
    const legacyId = (number: string) => LEGACY_CATALOG.documents.find((d) => d.number === number)!.id;
    const old = [
      legacyId('СП РК EN 1993-1-1:2005/2011'),
      legacyId('СН РК 3.02-01-2018'), // на сайте новее — 2023
      legacyId('СН РК 1.01-01-2011'), // на сайте нет
      'gost-26020-83',
    ];
    const migrated = migrateFavorites(old, LEGACY_CATALOG, CATALOG);
    const numbers = migrated.map((id) => CATALOG.documents.find((d) => d.id === id)!.number);
    expect(numbers).toEqual(['СП РК EN 1993-1-1:2005/2011', 'СН РК 3.02-01-2023', 'ГОСТ 26020-83']);
    // повторный запуск ничего не меняет
    expect(migrateFavorites(migrated, LEGACY_CATALOG, CATALOG)).toEqual(migrated);
  });
});
