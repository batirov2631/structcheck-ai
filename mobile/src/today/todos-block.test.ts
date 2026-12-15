import { describe, expect, it } from 'vitest';

import { todosBlockVisible, type Todo } from './tasks';

const todo = (id: string, date: string, done = false): Todo => ({ id, title: `Дело ${id}`, date, done });

describe('блок «Дела на сегодня» на «Главной»', () => {
  it('пусто → блока нет (вместо него строка «Добавить дело»)', () => {
    expect(todosBlockVisible([], '2026-12-16')).toBe(false);
  });

  it('дела только на другие дни → блока нет', () => {
    expect(todosBlockVisible([todo('1', '2026-12-15'), todo('2', '2026-12-17')], '2026-12-16')).toBe(false);
  });

  it('есть дело на сегодня → блок есть; сделанное тоже считается', () => {
    expect(todosBlockVisible([todo('1', '2026-12-16')], '2026-12-16')).toBe(true);
    expect(todosBlockVisible([todo('1', '2026-12-16', true)], '2026-12-16')).toBe(true);
  });
});
