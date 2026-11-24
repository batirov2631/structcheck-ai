/**
 * Безопасные переходы. dismissAll / dismissTo / back падают с ошибкой («The action 'POP_TO_TOP' was not
 * handled by any navigator»), если в стеке нет экранов, куда вернуться. Например, приложение запустилось
 * сразу на «Добро пожаловать» или «Как вас зовут?» — назад идти некуда. Поэтому сначала проверяем
 * canDismiss / canGoBack, иначе — replace на нужный экран.
 *
 * Важно (expo-router 58): dismissAll/dismissTo/replace не выполняются сразу, а ставятся в очередь,
 * а canDismiss() смотрит на стек в момент вызова. Два перехода подряд (двойное нажатие на «Курс»
 * или «Группу») ставили в очередь POP_TO_TOP дважды: второй приходил в стек из одного экрана →
 * «POP_TO_TOP was not handled». Поэтому, пока предыдущий переход не выполнился (NAV_LOCK_MS),
 * повторный resetTo/backTo не ставится в очередь.
 * Роутер передаётся параметром — так функции проверяют тесты.
 */

export interface RouterLike<Href> {
  canDismiss(): boolean;
  canGoBack(): boolean;
  dismissAll(): void;
  dismissTo(href: Href): void;
  replace(href: Href): void;
  back(): void;
}

/** Сколько ждать, пока очередь переходов expo-router выполнится. */
export const NAV_LOCK_MS = 800;

let lockedUntil = 0;

/** Можно начинать «переход с очисткой истории»? Если да — занимаем на NAV_LOCK_MS. */
function takeLock(now: number): boolean {
  if (now < lockedUntil) return false;
  lockedUntil = now + NAV_LOCK_MS;
  return true;
}

/** Для тестов: снять блокировку. */
export function resetNavLock(): void {
  lockedUntil = 0;
}

/**
 * Убрать из истории всё, что можно, и открыть экран (конец входа → главная).
 * Возвращает false, если такой же переход уже идёт (повтор проигнорирован).
 */
export function resetTo<Href>(router: RouterLike<Href>, href: Href, now: number = Date.now()): boolean {
  if (!takeLock(now)) return false;
  if (router.canDismiss()) router.dismissAll();
  router.replace(href);
  return true;
}

/** Вернуться к экрану в истории (например, к Профилю); если его там нет — открыть его. */
export function backTo<Href>(router: RouterLike<Href>, href: Href, now: number = Date.now()): boolean {
  if (!takeLock(now)) return false;
  if (router.canDismiss()) router.dismissTo(href);
  else router.replace(href);
  return true;
}

/** Назад; если назад некуда — на запасной экран. */
export function goBackOr<Href>(router: RouterLike<Href>, fallback: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
