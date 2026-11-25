// Проверка индекса перед публикацией: ключи и личные данные не должны попасть в git.
import assert from 'node:assert/strict';
import { it } from 'node:test';

import { findForbidden, redactContacts } from './publish-index.mjs';

it('ключ Google, строка GEMINI_API_KEY=, e-mail, телефон — находятся', () => {
  // Образец ключа собираем из частей, чтобы в репозитории не было строки, похожей на настоящий ключ.
  const fakeKey = ['AI', 'za', 'Sy', 'X'.repeat(33)].join('');
  assert.equal(findForbidden(`ключ ${fakeKey}`).length, 1);
  assert.equal(findForbidden('GEMINI_API_KEY = x').length, 1);
  assert.equal(findForbidden('пишите на student@kazgasa.kz').length, 1);
  assert.equal(findForbidden('тел. +7 701 123 45 67').length, 1);
});

it('обычный текст норм — чисто: номера документов, пунктов, формул', () => {
  assert.deepEqual(findForbidden('СП РК 5.01-102-2013, п. 4.5.1; СН РК 5.03-07-2013; EN 1993-1-1:2005; (6.17); 8 700 мм'), []);
});

it('телефон издателя в тексте нормы заменяется пометкой, остальной текст не трогается', () => {
  const src = JSON.stringify({ fragments: [{ text: 'АО «КазНИИСА». Тел./факс: +7 (727) 392 76 16 – приемная. 6.2.6 Срез' }] });
  const { text, replaced } = redactContacts(src);
  assert.equal(replaced, 1);
  assert.match(text, /Тел\.\/факс: \[телефон удалён\] – приемная\. 6\.2\.6 Срез/);
  assert.deepEqual(findForbidden(text), []);
});
