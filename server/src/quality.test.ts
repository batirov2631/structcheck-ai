import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseQuestions, toCsv } from './quality.ts';
import { NOT_FOUND_ANSWER } from './rag.ts';

describe('проверка качества ИИ: вопросы и таблица CSV', () => {
  it('вопросы: по строке, без пустых строк и комментариев «#», BOM и CRLF не мешают', () => {
    assert.deepEqual(parseQuestions('﻿# комментарий\r\nВопрос 1?\r\n\r\n  Вопрос 2?  \n'), ['Вопрос 1?', 'Вопрос 2?']);
  });

  it('CSV: BOM, «;», заголовок; кавычки и переносы внутри ячеек экранируются', () => {
    const csv = toCsv([
      { n: 1, question: 'Срез; балка?', answer: 'Ответ "в кавычках"\nвторая строка', sources: ['А, п. 1', 'Б, п. 2'], error: '', model: 'm' },
    ]);
    assert.ok(csv.startsWith('﻿№;Вопрос;Ответ;Источники;Не нашёл;Ошибка;Модель;Оценка;Комментарий\r\n'));
    assert.ok(csv.includes('1;"Срез; балка?";"Ответ ""в кавычках""\nвторая строка";"А, п. 1\nБ, п. 2";нет;;m;;\r\n'));
  });

  it('«Не нашёл»: да — для ответа «нет во фрагментах»; при ошибке — пусто', () => {
    const csv = toCsv([
      { n: 1, question: 'В', answer: `${NOT_FOUND_ANSWER} Предварительный ответ…`, sources: [], error: '', model: 'm' },
      { n: 2, question: 'В', answer: '', sources: [], error: 'Лимит', model: '' },
    ]);
    assert.match(csv, /\r\n1;В;[^\r]*;;да;;m;;\r\n/);
    assert.match(csv, /\r\n2;В;;;;Лимит;;;\r\n$/);
  });
});
