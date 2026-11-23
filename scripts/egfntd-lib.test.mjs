// Тесты разбора ЕГФНТД: node --test scripts/egfntd-lib.test.mjs (в интернет не ходят).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  baseNumber,
  docId,
  editionYear,
  groupOf,
  isNationalAnnex,
  isWorking,
  mergeRows,
  officialTitle,
  parseNumber,
  parsePage,
  specialtiesFor,
} from './egfntd-lib.mjs';

const PAGE = `
<div class="ntdgo-group" data-group-idx="0">
  <span class="ntdgo-group-title"> Методические документы Республики Казахстан </span>
  <span class="ntdgo-group-count">1 док.</span>
  <table><tr><td class="ntdgo-code">МД 1</td><td><a href="/x.pdf">x</a></td></tr></table>
</div>
<div class="ntdgo-group" data-group-idx="1">
  <span class="ntdgo-group-title">
     Строительные нормы Республики Казахстан (СН РК)
  </span>
  <span class="ntdgo-group-count">2 док.</span>
  <table>
   <tr><th>№</th></tr>
   <tr><td class="ntdgo-num">1</td><td class="ntdgo-code">СН РК 3.03-15-2014 (изм. 15.11.18_235-НК)</td>
       <td><a href="/media/egfntd/ntdgo/a.pdf" target="_blank">Проектирование железнодорожных вокзалов</a></td></tr>
   <tr><td class="ntdgo-num">2</td><td class="ntdgo-code">СН РК 2.04-01-2011</td>
       <td><a href="/media/egfntd/ntdgo/b.pdf">Защита от шума &amp; вибрации</a></td></tr>
  </table>
</div>`;

describe('страница', () => {
  it('берём только нужные разделы; сущности HTML раскодированы', () => {
    const rows = parsePage(PAGE);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].section, 'sn');
    assert.equal(rows[1].linkText, 'Защита от шума & вибрации');
  });

  it('счётчик «N док.» не совпал с таблицей — ошибка, а не тихий пропуск', () => {
    assert.throws(() => parsePage(PAGE.replace('2 док.', '3 док.')), /изменилась/);
  });
});

describe('номера', () => {
  it('номер и пометка об изменениях', () => {
    assert.deepEqual(parseNumber('СН РК 3.03-15-2014 (изм. 15.11.18_235-НК)'), {
      number: 'СН РК 3.03-15-2014',
      rest: '(изм. 15.11.18_235-НК)',
      annexOf: null,
    });
    assert.equal(parseNumber('СП РК EN 1993-1-1:2005/2011').number, 'СП РК EN 1993-1-1:2005/2011');
    assert.equal(parseNumber('МСН 2.02-05-2000* СТОЯНКИ АВТОМОБИЛЕЙ').number, 'МСН 2.02-05-2000*');
    assert.equal(parseNumber('НТП РК 09-01-1.2-2011').number, 'НТП РК 09-01-1.2-2011');
    // ошибки набора на сайте: латинская C, нет пробела; старые СНиП без «РК»
    assert.equal(parseNumber('CП РК 2.02-101-2022').number, 'СП РК 2.02-101-2022');
    assert.equal(parseNumber('СН РК3.02-11-2011').number, 'СН РК 3.02-11-2011');
    assert.equal(parseNumber('СНиП 3.02.03-84').number, 'СНиП 3.02.03-84');
    assert.equal(parseNumber('СН РК 1_03_02_2014').number, 'СН РК 1.03-02-2014');
    assert.equal(parseNumber('СП РК EN 1991-1-1:2002/2011').number.includes('EN 1991'), true);
  });

  it('«НП к …» — национальное приложение к документу', () => {
    const p = parseNumber('НП к СП РК EN 1991-1-3:2003/2017');
    assert.equal(p.annexOf, 'СП РК EN 1991-1-3:2003/2017');
    assert.equal(parseNumber('СН РК 2.04-01-2011').annexOf, null);
  });

  it('номер без года и год редакции', () => {
    assert.equal(baseNumber('СН РК 2.04-01-2011'), 'СН РК 2.04-01');
    assert.equal(baseNumber('СП РК EN 1993-1-1:2005/2011'), 'СП РК EN 1993-1-1');
    assert.equal(baseNumber('МСН 2.02-05-2000*'), 'МСН 2.02-05');
    assert.equal(baseNumber('СП РК 2.03-30-2017*'), baseNumber('СП РК 2.03-30-2017'));
    assert.equal(baseNumber('СП РК EN 1990:2002+A1:2005/2011'), baseNumber('СП РК EN 1990:2002:A1:2005/2011'));
    assert.equal(editionYear('СП РК EN 1993-1-1:2005/2011'), 2011);
    assert.equal(editionYear('СН РК 2.04-01-2011'), 2011);
  });

  it('название: текст ссылки, а если он повторяет номер — то, что после номера', () => {
    const code = 'МСН 1.01-01-2009 «Система межгосударственных нормативных документов в строительстве»';
    const row = { code, linkText: code };
    assert.equal(officialTitle(row, parseNumber(code)), 'Система межгосударственных нормативных документов в строительстве');
  });

  it('id для приложения', () => {
    assert.equal(docId('СП РК EN 1993-1-1:2005/2011'), 'sp-rk-en-1993-1-1-2005-2011');
    assert.equal(docId('СНиП РК 4.01-02-2009'), 'snip-rk-4-01-02-2009');
  });
});

describe('группы и специальности', () => {
  it('группа по номеру', () => {
    assert.deepEqual(groupOf('СН РК 2.04-01-2011'), { group: '2', subgroup: '2.04' });
    assert.deepEqual(groupOf('СП РК EN 1998-1:2004/2012'), { group: 'EN', subgroup: 'EN 1998' });
    assert.deepEqual(groupOf('НТП РК 09-01-1.2-2011'), { group: 'НТП', subgroup: 'НТП' });
  });

  it('правила автора', () => {
    assert.deepEqual(specialtiesFor('СП РК 5.01-102-2013').codes, ['rpzs']);
    assert.deepEqual(specialtiesFor('СП РК EN 1993-1-1:2005/2011').codes, ['rpzs']);
    assert.deepEqual(specialtiesFor('СП РК EN 1990:2002+A1:2005/2011').codes, ['all']);
    assert.deepEqual(specialtiesFor('СП РК 4.02-101-2012').codes, ['tgv']);
    assert.deepEqual(specialtiesFor('СН РК 3.02-01-2023').codes, ['arch', 'design']);
    assert.deepEqual(specialtiesFor('СН РК 1.03-03-2018').codes, ['geo']);
    assert.deepEqual(specialtiesFor('СН РК 2.02-01-2023').codes, ['all']);
    // не названо автором → все, с пометкой «назначить»
    assert.deepEqual(specialtiesFor('СП РК 2.03-30-2017'), { codes: ['all'], byRule: false });
  });
});

describe('ссылки и повторы', () => {
  const ok = { status: 200, contentType: 'application/pdf' };
  const bad = { status: 404, contentType: 'text/html' };

  it('рабочая — 2xx и не HTML (HTML вместо файла — это страница ошибки)', () => {
    assert.equal(isWorking(ok), true);
    assert.equal(isWorking(bad), false);
    assert.equal(isWorking({ status: 200, contentType: 'text/html; charset=utf-8' }), false);
  });

  it('национальное приложение распознаётся по имени файла', () => {
    assert.equal(isNationalAnnex('/НП%20к%20СП%20РК%20EN%201993-1-1.pdf'), true);
    assert.equal(isNationalAnnex('/media/egfntd/ntdgo/126-8.zip'), false);
  });

  it('повторы: основная — рабочая, нерабочая — запасная, национальное приложение — отдельно', () => {
    const n = 'СП РК EN 1993-1-1:2005/2011';
    const docs = mergeRows([
      { number: n, href: '/media/egfntd/ntdgo/126-5.zip', check: bad },
      { number: n, href: '/НП%20к%20СП%20РК%20EN%201993-1-1.pdf', check: ok },
      { number: n, href: '/media/egfntd/ntdgo/126-8.zip', check: ok },
    ]);
    assert.equal(docs.length, 1);
    assert.equal(docs[0].main.href, '/media/egfntd/ntdgo/126-8.zip');
    assert.equal(docs[0].alternates.length, 1);
    assert.equal(docs[0].annexes.length, 1);
  });

  it('строка «НП к …» прикрепляется к своему документу, даже если номер записан чуть иначе', () => {
    const docs = mergeRows([
      { number: 'СП РК EN 1990:2002:A1:2005/2011', annexOf: null, href: '/a.zip', check: ok },
      { number: 'СП РК EN 1990:2002+A1:2005/2011', annexOf: 'СП РК EN 1990:2002+A1:2005/2011', href: '/126-1.zip', check: ok },
    ]);
    assert.equal(docs.length, 1);
    assert.equal(docs[0].number, 'СП РК EN 1990:2002:A1:2005/2011');
    assert.equal(docs[0].annexes.length, 1);
  });
});
