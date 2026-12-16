/**
 * Окно «PDF не получился»: понятное сообщение и кнопка «Подробнее» с этапом и текстом ошибки —
 * в режиме npm run demo (--no-dev) лога в терминале может не быть, а подробность нужна.
 */

import { appAlert } from '@/components/app-alert';

export function alertPdfProblem(title: string, problem: { message: string; detail?: string }): void {
  const { detail } = problem;
  appAlert(
    title,
    problem.message,
    detail
      ? [
          { text: 'Подробнее', onPress: () => appAlert('Подробности ошибки', detail) },
          { text: 'OK', style: 'cancel' },
        ]
      : undefined,
  );
}
