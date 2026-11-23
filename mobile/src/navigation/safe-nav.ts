/**
 * Безопасные переходы. dismissAll / dismissTo / back падают с ошибкой («The action 'POP_TO_TOP' was not
 * handled by any navigator»), если в стеке нет экранов, куда вернуться. Например, приложение запустилось
 * сразу на «Добро пожаловать» или «Как вас зовут?» — назад идти некуда. Поэтому сначала проверяем
 * canDismiss / canGoBack, иначе — replace на нужный экран.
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

/** Убрать из истории всё, что можно, и открыть экран (конец входа → главная). */
export function resetTo<Href>(router: RouterLike<Href>, href: Href): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace(href);
}

/** Вернуться к экрану в истории (например, к Профилю); если его там нет — открыть его. */
export function backTo<Href>(router: RouterLike<Href>, href: Href): void {
  if (router.canDismiss()) router.dismissTo(href);
  else router.replace(href);
}

/** Назад; если назад некуда — на запасной экран. */
export function goBackOr<Href>(router: RouterLike<Href>, fallback: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
