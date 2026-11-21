import { describe, expect, it } from 'vitest';
import { SPECIALTIES } from '../profile/specialties';
import {
  browserUrl,
  CATALOG,
  countByKind,
  filterAndGroup,
  gostGroupId,
  isGost,
  matchesQuery,
  matchesSpecialty,
  siteName,
  specialtiesLabel,
  statusLabel,
  toOpenableUrl,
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

  it('подгруппы ГОСТов по номеру', () => {
    expect(gostGroupId({ number: 'ГОСТ 26020-83', section: 'gost' })).toBe('gost-rolled');
    expect(gostGroupId({ number: 'ГОСТ 21.101-97', section: 'drafting' })).toBe('gost-spds');
    expect(gostGroupId({ number: 'ГОСТ 2.301-68', section: 'drafting' })).toBe('gost-eskd');
    expect(gostGroupId({ number: 'ГОСТ 2.316', section: 'drafting' })).toBe('gost-eskd');
  });
});

describe('фильтр по реальному каталогу', () => {
  it('в каталоге 40 документов, из них 10 ГОСТов', () => {
    expect(CATALOG.documents).toHaveLength(40);
    expect(CATALOG.documents.filter(isGost)).toHaveLength(10);
  });

  it('РПЗС, нормы: есть СП РК EN 1993-1-1 и общие документы, нет документов только для ТГВ', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'norms', specialty: 'rpzs', query: '' });
    const ids = groups.flatMap((g) => g.documents.map((d) => d.id));
    expect(ids).toContain('sp-en-1993-1-1');
    expect(ids).toContain('sn-1.01-01-2011'); // all
    expect(ids).not.toContain('sp-4.02-101-2012'); // только ТГВ
    expect(ids.every((id) => !id.startsWith('gost'))).toBe(true);
  });

  it('РПЗС, ГОСТы: все 10, по подгруппам 3 + 1 + 6', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'gost', specialty: 'rpzs', query: '' });
    expect(groups.map((g) => [g.id, g.documents.length])).toEqual([
      ['gost-rolled', 3],
      ['gost-spds', 1],
      ['gost-eskd', 6],
    ]);
    expect(groups.flatMap((g) => g.documents).every((d) => d.number.startsWith('ГОСТ'))).toBe(true);
  });

  it('ТГВ, ГОСТы: общие ГОСТы по оформлению (all) видны, сортамент — только для РПЗС', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'gost', specialty: 'tgv', query: '' });
    expect(groups.map((g) => g.id)).toEqual(['gost-spds', 'gost-eskd']);
  });

  it('счётчики на переключателе', () => {
    expect(countByKind(CATALOG, { specialty: 'rpzs', query: '' }).gost).toBe(10);
    expect(countByKind(CATALOG, { specialty: null, query: '' })).toEqual({ norms: 30, gost: 10 });
    // Поиск «сейсм» из норм оставляет 0 ГОСТов — экран покажет «Очистить поиск».
    expect(countByKind(CATALOG, { specialty: null, query: 'сейсм' }).gost).toBe(0);
  });

  it('разделы норм идут в порядке каталога, пустые убраны', () => {
    const groups = filterAndGroup(CATALOG, { kind: 'norms', specialty: 'geo', query: '' });
    const order = CATALOG.sections.map((s) => s.id);
    const shown = groups.map((g) => g.id);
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
    expect(groups.map((g) => g.id)).toEqual(['seismic']);
  });

  it('подписи специальностей', () => {
    expect(specialtiesLabel(CATALOG, ['rpzs', 'arch'])).toBe('РПЗС, Архитектура');
  });
});

describe('ссылки для браузера', () => {
  it('русские буквы и пробелы кодируются, закодированные ссылки не трогаем', () => {
    expect(browserUrl('https://kazniisa.kz/СП-РК.pdf')).toBe(
      'https://kazniisa.kz/%D0%A1%D0%9F-%D0%A0%D0%9A.pdf',
    );
    expect(browserUrl('https://a.kz/my file.pdf')).toBe('https://a.kz/my%20file.pdf');
    const encoded = 'https://kbexpert.kz/%D0%93%D0%9E%D0%A1%D0%A2.pdf';
    expect(browserUrl(encoded)).toBe(encoded);
  });

  it('название сайта для кнопки', () => {
    expect(siteName('https://www.gov.kz/uploads/2020/x.doc')).toBe('gov.kz');
    expect(siteName('https://ru.wikisource.org/wiki/ГОСТ')).toBe('ru.wikisource.org');
    expect(siteName('https://prg.kz/document?doc_id=1')).toBe('prg.kz');
  });

  it.each([
    ['не ссылка', 'просто текст'],
    ['другой протокол', 'ftp://files.kz/doc.pdf'],
    ['нет домена', 'https://'],
    ['домен без точки', 'https://localhost/doc'],
    ['пробел в домене', 'https://bad host.kz/doc'],
  ])('ссылка с ошибкой (%s) — не открываем, покажем сообщение', (_name, url) => {
    expect(toOpenableUrl(url)).toBeNull();
  });

  it('ссылка kazniisa.kz с русскими буквами открывается после кодирования', () => {
    const d = CATALOG.documents.find((x) => x.id === 'sp-2.03-30-2017')!;
    const url = toOpenableUrl(d.source);
    expect(url).not.toBeNull();
    expect(url).toMatch(/^https:\/\/kazniisa\.kz\/.+%D0%A1%D0%9F-%D0%A0%D0%9A-2\.03-30-2017/);
    expect(decodeURI(url!)).toBe(d.source);
  });

  it.each(CATALOG.documents.map((d) => [d.id, d.source] as const))(
    'документ %s: ссылка валидна после кодирования',
    (_id, source) => {
      const url = toOpenableUrl(source);
      expect(url).not.toBeNull();
      expect(url).toMatch(/^[\x21-\x7E]+$/);
      const parsed = new URL(url!);
      expect(['http:', 'https:']).toContain(parsed.protocol);
      expect(parsed.hostname).toContain('.');
      // Кодирование не потеряло и не испортило ни одного символа.
      expect(decodeURI(url!)).toBe(decodeURI(source));
    },
  );

  it('все ссылки-источники памятки по оформлению валидны', () => {
    const sources = GUIDE.topics.flatMap((t) => t.sources ?? []);
    expect(sources.length).toBeGreaterThan(0);
    for (const s of sources) expect(toOpenableUrl(s)).not.toBeNull();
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
