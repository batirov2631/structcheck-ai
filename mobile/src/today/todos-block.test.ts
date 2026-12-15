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

describe('дело с предметом (2026-12-16)', () => {
  it('предмет сохраняется и читается; у старых дел без предмета ничего не ломается', async () => {
    const { parseTodos, serializeList } = await import('./tasks');
    const raw = serializeList([todo('1', '2026-12-16'), { ...todo('2', '2026-12-16'), subject: 'Физика' }]);
    const back = parseTodos(raw);
    expect(back[0].subject).toBeUndefined();
    expect(back[1].subject).toBe('Физика');
  });
});
