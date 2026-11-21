import { describe, expect, it } from 'vitest';
import { SPECIALTIES } from '../profile/specialties';
import {
  browserUrl,
  CATALOG,
  filterAndGroup,
  isGost,
  matchesQuery,
  matchesSpecialty,
  specialtiesLabel,
  statusLabel,
  type NormDocument,
} from './catalog';
import { GUIDE, parseChecked, serializeChecked, toggleChecked } from './drafting';

const doc = (over: Partial<NormDocument>): NormDocument => ({
  id: 'x',
  number: 'СП РК 1.00-00-2000',
  title: 'Название',
  section: 'general',
  specialties: ['all'],
  status: 'проверить',
  source: 'https://example.org',
  ...over,
});

describe('правила каталога', () => {
  it('ГОСТ — по номеру, остальное — нормы', () => {
    expect(isGost({ number: 'ГОСТ 26020-83' })).toBe(true);
    expect(isGost({ number: 'СП РК EN 1993-1-1:2005/2011' })).toBe(false);
    expect(isGost({ number: 'МСН 4.03-01-2003' })).toBe(false);
  });

  it('статус: «действует» и «статус уточняется»', () => {
    expect(statusLabel({ status: 'действует' })).toBe('действует');
    expect(statusLabel({ status: 'проверить' })).toBe('статус уточняется');
  });

  it('специальность: свой код или all', () => {
    expect(matchesSpecialty(doc({ specialties: ['rpzs'] }), 'rpzs')).toBe(true);
    expect(matchesSpecialty(doc({ specialties: ['all'] }), 'rpzs')).toBe(true);
    expect(matchesSpecialty(doc({ specialties: ['tgv'] }), 'rpzs')).toBe(false);
    expect(matchesSpecialty(doc({ specialties: ['tgv'] }), null)).toBe(true);
  });

  it('поиск по номеру и названию, без учёта регистра и ё', () => {
    const d = doc({ number: 'СН РК 2.04-04-2013', title: 'Строительная теплотехника' });
    expect(matchesQuery(d, '')).toBe(true);
    expect(matchesQuery(d, '2.04-04')).toBe(true);
    expect(matchesQuery(d, 'ТЕПЛОТЕХНИКА')).toBe(true);
    expect(matchesQuery(d, 'сн теплотех')).toBe(true);
    expect(matchesQuery(d, 'сейсм')).toBe(false);
    expect(matchesQuery(doc({ title: 'Чертёжные шрифты' }), 'чертежные')).toBe(true);
  });
});

describe('фильтр по реальному каталогу', () => {
  it('РПЗС, нормы: есть СП РК EN 1993-1-1 и общие документы, нет документов только для ТГВ', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'norms', specialty: 'rpzs', query: '' });
    const ids = groups.flatMap((g) => g.documents.map((d) => d.id));
    expect(ids).toContain('sp-en-1993-1-1');
    expect(ids).toContain('sn-1.01-01-2011'); // all
    expect(ids).not.toContain('sp-4.02-101-2012'); // только ТГВ
    expect(ids.every((id) => !id.startsWith('gost'))).toBe(true);
  });

  it('ГОСТы: только документы с «ГОСТ» в номере', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'gost', specialty: null, query: '' });
    const docs = groups.flatMap((g) => g.documents);
    expect(docs.length).toBeGreaterThan(0);
    expect(docs.every((d) => d.number.startsWith('ГОСТ'))).toBe(true);
  });

  it('разделы идут в порядке каталога, пустые убраны', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'norms', specialty: 'geo', query: '' });
    const order = CATALOG.sections.map((s) => s.id);
    const shown = groups.map((g) => g.section.id);
    expect(shown).toEqual(order.filter((id) => shown.includes(id)));
    expect(groups.every((g) => g.documents.length > 0)).toBe(true);
  });

  it('ТПГС пока видит только общие документы (all)', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'norms', specialty: 'tpgs', query: '' });
    const docs = groups.flatMap((g) => g.documents);
    expect(docs.every((d) => d.specialties.includes('all'))).toBe(true);
  });

  it('поиск «сейсм» находит документы по сейсмике', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'norms', specialty: null, query: 'сейсм' });
    expect(groups.map((g) => g.section.id)).toEqual(['seismic']);
  });

  it('ссылки для браузера: русские буквы кодируются, закодированные не трогаем', () => {
    expect(browserUrl('https://kazniisa.kz/СП-РК.pdf')).toBe(
      'https://kazniisa.kz/%D0%A1%D0%9F-%D0%A0%D0%9A.pdf',
    );
    const encoded = 'https://kbexpert.kz/%D0%93%D0%9E%D0%A1%D0%A2.pdf';
    expect(browserUrl(encoded)).toBe(encoded);
    expect(browserUrl('https://prg.kz/document?doc_id=30002445')).toBe(
      'https://prg.kz/document?doc_id=30002445',
    );
  });

  it('все ссылки каталога после обработки — без русских букв и пробелов', () => {
    for (const d of CATALOG.documents) {
      expect(browserUrl(d.source)).toMatch(/^[\x21-\x7E]+$/);
    }
  });

  it('подписи специальностей', () => {
    expect(specialtiesLabel(CATALOG, ['rpzs', 'arch'])).toBe('РПЗС, Архитектура');
  });
});

describe('проверка данных norms-catalog.json (файл не меняем — только проверяем)', () => {
  const sectionIds = new Set(CATALOG.sections.map((s) => s.id));
  const codes = new Set(Object.keys(CATALOG.meta.specialtyCodes));

  it('id документов не повторяются', () => {
    const ids = CATALOG.documents.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(CATALOG.documents.map((d) => [d.id, d] as const))('%s: поля заполнены правильно', (_id, d) => {
    expect(d.number.trim()).not.toBe('');
    expect(d.title.trim()).not.toBe('');
    expect(sectionIds.has(d.section)).toBe(true);
    expect(d.specialties.length).toBeGreaterThan(0);
    expect(d.specialties.every((c) => codes.has(c))).toBe(true);
    expect(['действует', 'проверить']).toContain(d.status);
    expect(d.source).toMatch(/^https?:\/\//);
  });

  it('коды специальностей каталога совпадают с кодами приложения', () => {
    const appCodes = SPECIALTIES.map((s) => s.id).filter((id) => id !== 'other');
    const catalogCodes = [...codes].filter((c) => c !== 'all');
    expect([...catalogCodes].sort()).toEqual([...appCodes].sort());
  });
});

describe('памятка по оформлению и чек-лист', () => {
  it('в памятке есть предупреждение, таблица форматов и чек-лист', () => {
    expect(GUIDE.meta.disclaimer.length).toBeGreaterThan(0);
    expect(GUIDE.topics.find((t) => t.id === 'formats')?.table?.rows.length).toBeGreaterThan(0);
    expect(GUIDE.topics.find((t) => t.id === 'checklist')?.check?.length).toBeGreaterThan(0);
  });

  it('id тем не повторяются', () => {
    const ids = GUIDE.topics.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  const items = ['Формат', 'Рамка', 'Штамп'];

  it('галочка ставится и снимается', () => {
    expect(toggleChecked([], 'Рамка')).toEqual(['Рамка']);
    expect(toggleChecked(['Рамка', 'Штамп'], 'Рамка')).toEqual(['Штамп']);
  });

  it('сохранённые галочки читаются обратно', () => {
    expect(parseChecked(serializeChecked(['Формат', 'Штамп']), items)).toEqual(['Формат', 'Штамп']);
  });

  it('галочки на пункты, которых больше нет, отбрасываются; мусор — пусто', () => {
    expect(parseChecked(serializeChecked(['Формат', 'Удалённый пункт']), items)).toEqual(['Формат']);
    expect(parseChecked('мусор', items)).toEqual([]);
    expect(parseChecked(null, items)).toEqual([]);
  });
});
