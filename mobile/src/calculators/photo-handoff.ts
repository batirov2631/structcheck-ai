/**
 * Передача данных между экранами калькулятора (2026-12-16):
 *   калькулятор → «Решение по фото»: фото и распознанный текст;
 *   «Решение по фото» → калькулятор: выражение для кнопки «В калькулятор».
 * peek + clear, а не «взять один раз»: в собранной версии экран может отрисоваться дважды,
 * и одноразовая передача терялась (как было с импортом расписания, ab6f547).
 */

import type { MathKind } from './math-photo-client';

export interface PhotoSolutionInput {
  /** data:… — только в памяти, не сохраняется. */
  uri: string;
  text: string;
  type: MathKind;
}

let photo: PhotoSolutionInput | null = null;
let calcInput: string | null = null;

export function setPhotoSolution(input: PhotoSolutionInput): void {
  photo = input;
}
export function peekPhotoSolution(): PhotoSolutionInput | null {
  return photo;
}
export function clearPhotoSolution(): void {
  photo = null;
}

export function setCalcInput(expression: string): void {
  calcInput = expression;
}
export function peekCalcInput(): string | null {
  return calcInput;
}
export function clearCalcInput(): void {
  calcInput = null;
}
