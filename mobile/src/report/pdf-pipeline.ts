/**
 * Создание PDF-отчёта по шагам с запасными путями (2026-12-16). PDF создаётся всегда:
 *   1) Manrope + колонтитул «Предварительный расчёт… · стр. N из M» (pdf-lib + fontkit);
 *   2) не вышел колонтитул — PDF с Manrope без колонтитула;
 *   3) не загрузился шрифт или не напечатался HTML со шрифтом — системный шрифт.
 * Без колонтитула предупреждение остаётся блоком в конце документа (.doc-footer в html.ts).
 * Каждый шаг ограничен по времени: зависшая загрузка шрифта (например, ноутбук с Metro недоступен
 * в режиме --no-dev) больше не оставляет «Готовлю PDF…» навсегда.
 * Зависимости передаются параметром — тесты проверяют запасные пути без iPhone.
 */

import { withReportFonts, type ReportFonts } from './font-face';
import { PAGE_RULE, PAGE_RULE_NO_MARGIN } from './html';

export type PdfStage = 'fonts' | 'footer' | 'print-font' | 'print' | 'rename' | 'share' | 'unavailable';

export class PdfError extends Error {
  constructor(
    readonly stage: PdfStage,
    readonly cause: unknown,
  ) {
    super(`${stage}: ${errorText(cause)}`);
    this.name = 'PdfError';
  }
}

export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e) ?? String(e);
  } catch {
    return String(e);
  }
}

/** Понятное сообщение пользователю по этапу, на котором PDF не получился. */
export function pdfErrorMessage(stage: PdfStage): string {
  switch (stage) {
    case 'unavailable':
      return 'На этом устройстве нельзя поделиться файлом.';
    case 'share':
      return 'PDF создан, но меню «Поделиться» не открылось. Закройте другие окна и попробуйте ещё раз.';
    default:
      return 'Не удалось создать PDF: iPhone не смог напечатать отчёт. Попробуйте ещё раз.';
  }
}

export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`нет ответа за ${Math.round(ms / 1000)} с`);
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new TimeoutError(ms)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export interface ReportPdfDeps {
  loadFonts(): Promise<ReportFonts>;
  /** HTML → файл PDF, возвращает адрес. */
  print(html: string): Promise<string>;
  readBytes(uri: string): Promise<Uint8Array>;
  writeBytes(uri: string, bytes: Uint8Array): Promise<void> | void;
  /** Дорисовать колонтитул (pdf-footer.ts). */
  stamp(pdf: Uint8Array, font: Uint8Array): Promise<Uint8Array>;
  /** Подробность в лог (на телефоне — терминал npm run dev). */
  log(stage: PdfStage, error: unknown): void;
}

export interface ReportPdfOutcome {
  uri: string;
  footer: boolean;
  font: 'manrope' | 'system';
  /** Что не получилось по дороге (для лога и «Подробнее»). */
  problems: string[];
}

export const PDF_TIMEOUTS = { fonts: 8000, print: 30000, footer: 20000 };

export async function makeReportPdf(html: string, deps: ReportPdfDeps, timeouts = PDF_TIMEOUTS): Promise<ReportPdfOutcome> {
  const problems: string[] = [];
  const note = (stage: PdfStage, e: unknown) => {
    problems.push(`${stage}: ${errorText(e)}`);
    deps.log(stage, e);
  };

  let fonts: ReportFonts | null = null;
  try {
    fonts = await withTimeout(deps.loadFonts(), timeouts.fonts);
  } catch (e) {
    note('fonts', e);
  }

  const base = html.replace(PAGE_RULE, PAGE_RULE_NO_MARGIN);

  if (fonts) {
    // 1) Шрифт + колонтитул.
    try {
      const stampedHtml = withReportFonts(base, fonts).replace('<body>', '<body class="stamped">');
      const uri = await withTimeout(deps.print(stampedHtml), timeouts.print);
      const stamped = await withTimeout(
        deps.readBytes(uri).then((bytes) => deps.stamp(bytes, fonts!.regular)),
        timeouts.footer,
      );
      await deps.writeBytes(uri, stamped);
      return { uri, footer: true, font: 'manrope', problems };
    } catch (e) {
      note('footer', e);
    }
    // 2) Шрифт без колонтитула.
    try {
      const uri = await withTimeout(deps.print(withReportFonts(base, fonts)), timeouts.print);
      return { uri, footer: false, font: 'manrope', problems };
    } catch (e) {
      note('print-font', e);
    }
  }

  // 3) Системный шрифт, без колонтитула — предупреждение в конце документа.
  try {
    const uri = await withTimeout(deps.print(base), timeouts.print);
    return { uri, footer: false, font: 'system', problems };
  } catch (e) {
    note('print', e);
    throw new PdfError('print', e);
  }
}
