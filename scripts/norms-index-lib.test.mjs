// Тесты нарезки норм для ИИ: node --test scripts/norms-index-lib.test.mjs (без сети).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { clauseAt, cleanText, dot, isRussianPage, kazakhShare, normalize, splitFragments } from './norms-index-lib.mjs';

describe('язык страницы', () => {
  it('казахская страница — не берём, русская — берём', () => {
    assert.equal(isRussianPage('Нормативтік құжаттың мақсаты және функционалдық талаптар'), false);
    assert.equal(isRussianPage('Цель нормативного документа и функциональные требования'), true);
    assert.equal(kazakhShare('12345'), 0);
  });
});

describe('очистка текста', () => {
  it('оглавление и номера страниц убираются', () => {
    const t = cleanText('4.1 Цель документа ..........................2\n4.2 Требования……………3\n\n5\n\n4.1 Цель документа\nТекст пункта.');
    assert.equal(t, '4.1 Цель документа\nТекст пункта.');
  });

  it('формула Word «по символу в строке» склеивается, математические буквы — обычные', () => {
    const t = cleanText('условию:\r𝑁\r𝑒𝑑\r≤1,0.\r(6.5)\rДалее текст.');
    assert.match(t, /Ned≤1,0\./);
    assert.doesNotMatch(t, /𝑁/);
  });

  it('оглавление Word (табуляция и номер страницы) убирается; маркер страницы сохраняется', () => {
    const t = cleanText('6.2.3 Центрально-растянутые элементы\t49\n\t\n\fТекст страницы.');
    assert.equal(t, '\fТекст страницы.');
  });

  it('ячейки таблиц Word разделяются « | »', () => {
    assert.match(cleanText('Класс\x07С245\x07'), /Класс \| С245 \|/);
  });
});

describe('пункты', () => {
  it('номер пункта в начале строки', () => {
    assert.equal(clauseAt('6.2.3 Центрально-растянутые элементы'), '6.2.3');
    assert.equal(clauseAt('4.1 Цель нормативного документа'), '4.1');
    assert.equal(clauseAt('3.1 Нагрузки: воздействие'), '3.1');
    assert.equal(clauseAt('5 ТРЕБОВАНИЯ К РАБОЧИМ ХАРАКТЕРИСТИКАМ'), '5');
    assert.equal(clauseAt('AB.1 Статический расчет'), 'AB.1');
    assert.equal(clauseAt('В.2 Общие положения'), 'В.2');
    assert.equal(clauseAt('(6.5)'), null);
    assert.equal(clauseAt('2011 год'), null);
    assert.equal(clauseAt('1,5 м от стены'), null);
  });

  it('фрагменты по пунктам; мелкие объединяются; длинные режутся; страница PDF сохраняется', () => {
    const long = 'Очень длинное предложение про нагрузки. '.repeat(60);
    const text = `\fВведение к документу.\n3.1 Нагрузки: коротко.\n3.2 Основание: коротко.\n\f4.1 Цель\n${long}\n4.2 Требования\n${'Текст требований достаточной длины. '.repeat(12)}`;
    const f = splitFragments(text, { maxChars: 1500, minChars: 300 });
    assert.equal(f[0].clause, 'вводная часть–3.2');
    assert.equal(f[0].page, 1);
    const p41 = f.filter((x) => x.clause === '4.1');
    assert.ok(p41.length >= 2, 'длинный пункт разрезан');
    assert.ok(p41.every((x) => x.text.length <= 1500));
    assert.equal(p41[0].page, 2);
    assert.ok(f.some((x) => x.clause === '4.2'));
  });
});

describe('введение', () => {
  it('«ПРЕДИСЛОВИЕ» после оборванной строки оглавления — свой блок, а не пункт 6.2.10', () => {
    const f = splitFragments(`6.2.10 Элементы, подверженные изгибу,\nПРЕДИСЛОВИЕ\n${'Текст предисловия. '.repeat(30)}`);
    assert.equal(f.at(-1).clause, 'предисловие');
  });
});

describe('векторы', () => {
  it('нормированный вектор: длина 1, близость с собой = 1', () => {
    const v = normalize([3, 4]);
    assert.ok(Math.abs(dot(v, v) - 1) < 1e-12);
    assert.ok(Math.abs(dot(normalize([1, 0]), normalize([0, 1]))) < 1e-12);
  });
});
