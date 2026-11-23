/**
 * Как открыть ссылку-источник — по тому, что отдаёт сайт (код ответа и тип файла).
 * Встроенный браузер iPhone не показывает файлы Word (.doc) и файлы «как вложение»
 * (сайт просит скачать), поэтому их приложение скачивает и открывает в системном
 * просмотрщике iOS. Чистая функция — её проверяют тесты.
 */

export interface LinkCheck {
  /** Код ответа сайта: 200, 206, 404… */
  status: number;
  /** Заголовок Content-Type, например 'application/pdf'. */
  contentType: string;
  /** Заголовок Content-Disposition, например 'attachment; filename=…'. */
  disposition: string;
}

export type OpenPlan =
  | { action: 'browser' }
  | { action: 'file'; extension: string; mimeType: string }
  /** ZIP-архив (так на ЕГФНТД лежат Еврокоды): скачать, достать PDF/Word и показать. */
  | { action: 'zip' }
  | { action: 'not-found'; status: number }
  | { action: 'server-error'; status: number };

const FILE_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/rtf': 'rtf',
  'text/rtf': 'rtf',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

/** Расширение из адреса: '.../file.doc?x=1' → 'doc'. */
function extensionFromUrl(url: string): string | null {
  const path = url.split(/[?#]/)[0];
  const m = /\.([a-z0-9]{2,5})$/i.exec(path);
  return m ? m[1].toLowerCase() : null;
}

/** Имя файла из Content-Disposition: filename="СП.pdf" → 'pdf'. */
function extensionFromDisposition(disposition: string): string | null {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  return m ? extensionFromUrl(m[1]) : null;
}

export function planOpen(check: LinkCheck, url: string): OpenPlan {
  const { status } = check;
  if (status === 404 || status === 410) return { action: 'not-found', status };
  if (status >= 500) return { action: 'server-error', status };

  const type = check.contentType.split(';')[0].trim().toLowerCase();
  const isAttachment = /attachment/i.test(check.disposition);

  // ZIP iPhone сам не открывает — приложение достанет документ из архива.
  if (/zip/.test(type) || extensionFromUrl(url) === 'zip' || extensionFromDisposition(check.disposition) === 'zip') {
    return { action: 'zip' };
  }

  // Обычные веб-страницы и PDF без «скачать» встроенный браузер показывает сам.
  if (type === 'text/html' || type === 'application/xhtml+xml') return { action: 'browser' };
  if (type === 'application/pdf' && !isAttachment) return { action: 'browser' };

  const extension =
    FILE_TYPES[type] ?? extensionFromDisposition(check.disposition) ?? extensionFromUrl(url);
  const knownFile = extension !== null && Object.values(FILE_TYPES).includes(extension);

  // Word, Excel, RTF — всегда через просмотрщик; любой файл «как вложение» — тоже.
  if (knownFile && (isAttachment || type !== 'application/pdf')) {
    const mimeType =
      Object.entries(FILE_TYPES).find(([, ext]) => ext === extension)?.[0] ?? type;
    return { action: 'file', extension, mimeType };
  }

  // Неизвестное (или сайт не ответил на проверку) — пусть попробует браузер.
  return { action: 'browser' };
}
