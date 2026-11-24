import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { backTo, goBackOr, NAV_LOCK_MS, resetNavLock, resetTo, type RouterLike } from './safe-nav';

/**
 * Роутер-заглушка как в expo-router 58: canDismiss/canGoBack смотрят на стек СЕЙЧАС,
 * а dismissAll/dismissTo/replace/back ставятся в очередь и выполняются в flush().
 * Действие, которое нечем выполнить, — ошибка, как «POP_TO_TOP was not handled by any navigator».
 */
function queuedRouter(initial: string[]) {
  let stack = [...initial];
  const queue: (() => void)[] = [];
  const errors: string[] = [];
  const r: RouterLike<string> = {
    canDismiss: () => stack.length > 1,
    canGoBack: () => stack.length > 1,
    dismissAll: () =>
      queue.push(() => {
        if (stack.length <= 1) errors.push("The action 'POP_TO_TOP' was not handled by any navigator");
        else stack = stack.slice(0, 1);
      }),
    dismissTo: (h) =>
      queue.push(() => {
        const i = stack.lastIndexOf(h === '/profile' ? '(tabs)' : h);
        if (i === -1 || i === stack.length - 1) errors.push("The action 'POP_TO' was not handled by any navigator");
        else stack = stack.slice(0, i + 1);
      }),
    replace: (h) => queue.push(() => (stack = [...stack.slice(0, -1), h])),
    back: () =>
      queue.push(() => {
        if (stack.length <= 1) errors.push("The action 'GO_BACK' was not handled by any navigator");
        else stack = stack.slice(0, -1);
      }),
  };
  return {
    r,
    flush: () => {
      while (queue.length) queue.shift()!();
    },
    stack: () => stack,
    errors,
  };
}

beforeEach(() => resetNavLock());

describe('безопасные переходы', () => {
  it('первый запуск: имя → аватар → роль → школа → группа → курс → «/» → приветствие → главная, без POP_TO_TOP', () => {
    const nav = queuedRouter(['name', 'avatar', 'welcome', 'school', 'group', 'course']);
    resetTo(nav.r, '/', 0);
    nav.flush();
    expect(nav.stack()).toEqual(['/']);
    nav.r.replace('greeting'); // «/» перенаправляет на приветствие (Redirect)
    nav.flush();
    resetTo(nav.r, '/today', NAV_LOCK_MS + 1); // «Начать» на приветствии
    nav.flush();
    expect(nav.stack()).toEqual(['/today']);
    expect(nav.errors).toEqual([]);
  });

  it('двойное нажатие на «Курс»: без блокировки — POP_TO_TOP в стек из одного экрана; с блокировкой — нет', () => {
    // Так было: два resetTo до выполнения очереди.
    const before = queuedRouter(['welcome', 'school', 'group', 'course']);
    for (let i = 0; i < 2; i++) {
      if (before.r.canDismiss()) before.r.dismissAll();
      before.r.replace('/');
    }
    before.flush();
    expect(before.errors).toEqual(["The action 'POP_TO_TOP' was not handled by any navigator"]);

    // Так стало: второй resetTo в течение NAV_LOCK_MS игнорируется.
    const after = queuedRouter(['welcome', 'school', 'group', 'course']);
    expect(resetTo(after.r, '/', 1000)).toBe(true);
    expect(resetTo(after.r, '/', 1050)).toBe(false);
    after.flush();
    expect(after.errors).toEqual([]);
    expect(after.stack()).toEqual(['/']);
  });

  it('смена роли / группы из Профиля: вернуться к вкладкам (Профиль); двойное нажатие — без второго POP_TO', () => {
    const nav = queuedRouter(['(tabs)', 'welcome', 'school', 'group', 'course']);
    backTo(nav.r, '/profile', 0);
    backTo(nav.r, '/profile', 10);
    nav.flush();
    expect(nav.stack()).toEqual(['(tabs)']);
    expect(nav.errors).toEqual([]);
  });

  it('сброс PIN: стек начинается заново с одного экрана — «назад» и «конец входа» без ошибок', () => {
    const nav = queuedRouter(['name']);
    goBackOr(nav.r, '/');
    resetTo(nav.r, '/', 0);
    nav.flush();
    expect(nav.errors).toEqual([]);
    expect(nav.stack()).toEqual(['/']);
  });

  it('конец входа без истории (приветствие сразу после запуска) — только replace', () => {
    const nav = queuedRouter(['greeting']);
    resetTo(nav.r, '/today', 0);
    nav.flush();
    expect(nav.stack()).toEqual(['/today']);
    expect(nav.errors).toEqual([]);
  });

  it('после NAV_LOCK_MS переход снова разрешён', () => {
    const nav = queuedRouter(['a', 'b']);
    expect(resetTo(nav.r, '/', 0)).toBe(true);
    expect(resetTo(nav.r, '/', NAV_LOCK_MS + 1)).toBe(true);
  });
});

describe('сторож: опасные переходы только через safe-nav', () => {
  /** Все .ts/.tsx приложения, кроме тестов и самого safe-nav. */
  function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) return sources(p);
      return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !p.endsWith(join('navigation', 'safe-nav.ts')) ? [p] : [];
    });
  }

  it('нигде нет прямых dismissAll / dismissTo / popToTop / StackActions.popToTop', () => {
    const root = join(__dirname, '..');
    expect(sources(root).length).toBeGreaterThan(100); // проверяем, что файлы действительно нашлись
    expect(sources(root).some((p) => p.endsWith('use-finish-onboarding.ts'))).toBe(true);
    const bad = sources(root).filter((p) => /\.(dismissAll|dismissTo|popToTop)\(|StackActions/.test(readFileSync(p, 'utf8')));
    expect(bad).toEqual([]);
  });
});
