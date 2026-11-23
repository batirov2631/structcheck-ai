import { describe, expect, it } from 'vitest';

import { backTo, goBackOr, resetTo, type RouterLike } from './safe-nav';

/** Роутер-заглушка: depth — сколько экранов лежит под текущим. Записывает, что вызвали. */
function fakeRouter(depth: number) {
  const calls: string[] = [];
  const r: RouterLike<string> = {
    canDismiss: () => depth > 0,
    canGoBack: () => depth > 0,
    dismissAll: () => {
      if (depth === 0) throw new Error("The action 'POP_TO_TOP' was not handled by any navigator");
      calls.push('dismissAll');
    },
    dismissTo: (h) => {
      if (depth === 0) throw new Error('POP_TO');
      calls.push(`dismissTo ${h}`);
    },
    replace: (h) => calls.push(`replace ${h}`),
    back: () => {
      if (depth === 0) throw new Error("The action 'GO_BACK' was not handled");
      calls.push('back');
    },
  };
  return { r, calls };
}

describe('безопасные переходы', () => {
  it('конец входа: есть история — закрыть её и открыть экран', () => {
    const { r, calls } = fakeRouter(6); // имя → аватар → роль → школа → группа → курс
    resetTo(r, '/');
    expect(calls).toEqual(['dismissAll', 'replace /']);
  });

  it('конец входа без истории (приветствие сразу после запуска) — без ошибки POP_TO_TOP', () => {
    const { r, calls } = fakeRouter(0);
    expect(() => resetTo(r, '/today')).not.toThrow();
    expect(calls).toEqual(['replace /today']);
  });

  it('смена роли/группы: вернуться к Профилю; если его нет в истории — открыть', () => {
    const a = fakeRouter(4);
    backTo(a.r, '/profile');
    expect(a.calls).toEqual(['dismissTo /profile']);
    const b = fakeRouter(0);
    expect(() => backTo(b.r, '/profile')).not.toThrow();
    expect(b.calls).toEqual(['replace /profile']);
  });

  it('«Назад» без истории — на запасной экран', () => {
    const a = fakeRouter(1);
    goBackOr(a.r, '/');
    expect(a.calls).toEqual(['back']);
    const b = fakeRouter(0);
    expect(() => goBackOr(b.r, '/')).not.toThrow();
    expect(b.calls).toEqual(['replace /']);
  });
});
