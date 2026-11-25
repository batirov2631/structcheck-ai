/**
 * Открыть ссылку-источник. Это единственное место в разделе норм, где нужен интернет.
 *
 * 1. Быстро спрашиваем у сайта, что лежит по ссылке (только заголовки, без файла).
 * 2. Веб-страницу или обычный PDF открываем во встроенном браузере (Safari).
 * 3. Word (.doc) или файл «как вложение» скачиваем во временную папку и открываем
 *    в системном просмотрщике iOS — встроенный браузер такие файлы не показывает.
 *    ZIP-архив (Еврокоды на ЕГФНТД) скачиваем, достаём из него PDF или Word и показываем так же.
 * 4. Если ссылку открыть нельзя — показываем понятное сообщение, а не молчим.
 */

import { File, Paths } from 'expo-file-system';
import * as WebBrowser from 'expo-web-browser';
import { unzipSync } from 'fflate';
import { Platform } from 'react-native';

import { toOpenableUrl } from './catalog';
import { planOpen, type LinkCheck } from './open-plan';
import { extractedFileName, pickDocuments, type ZipDocument } from './zip-docs';

import { appAlert } from '@/components/app-alert';

const CHECK_TIMEOUT_MS = 8000;

async function request(url: string, method: 'HEAD' | 'GET', headers: Record<string, string>): Promise<LinkCheck> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    const res = await fetch(url, { method, headers, signal: controller.signal });
    return {
      status: res.status,
      contentType: res.headers.get('content-type') ?? '',
      disposition: res.headers.get('content-disposition') ?? '',
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Что отдаёт сайт. Некоторые сайты не любят HEAD — тогда просим только первый байт файла. */
async function checkLink(url: string): Promise<LinkCheck | 'offline'> {
  let head: LinkCheck | null = null;
  try {
    head = await request(url, 'HEAD', {});
    if (head.status < 400) return head;
  } catch {
    // попробуем GET
  }
  try {
    return await request(url, 'GET', { Range: 'bytes=0-0' });
  } catch {
    // Оба запроса не прошли: если и HEAD не ответил — скорее всего, нет интернета.
    return head ?? 'offline';
  }
}

async function openInBrowser(url: string) {
  try {
    const result = await WebBrowser.openBrowserAsync(url);
    if (result.type === WebBrowser.WebBrowserResultType.LOCKED) {
      appAlert('Браузер уже открыт', 'Закройте предыдущую страницу и попробуйте ещё раз.');
    }
  } catch {
    showOffline();
  }
}

function showOffline() {
  appAlert(
    'Не удалось открыть ссылку',
    'Проверьте подключение к интернету и попробуйте ещё раз. Если не помогает — сайт может быть недоступен.',
  );
}

async function openAsFile(url: string, extension: string, mimeType: string, title: string, fileId: string) {
  try {
    const safeId = fileId.replace(/[^a-z0-9.-]/gi, '-');
    const destination = new File(Paths.cache, `${safeId}.${extension}`);
    const file = await File.downloadFileAsync(url, destination, { idempotent: true });
    if (!(await file.canPreview({ mimeType }))) {
      appAlert(
        'Файл скачан, но не открывается',
        `iPhone не умеет показывать такие файлы (.${extension}). Откройте ссылку на компьютере.`,
      );
      return;
    }
    await file.preview({ title, mimeType });
  } catch {
    appAlert(
      'Не удалось скачать файл',
      'Проверьте подключение к интернету. Можно попробовать открыть ссылку в браузере.',
      [
        { text: 'Закрыть', style: 'cancel' },
        { text: 'Открыть в браузере', onPress: () => openInBrowser(url) },
      ],
    );
  }
}

/** Показать документ из уже распакованных байтов во встроенном просмотрщике iPhone. */
async function previewExtracted(data: Uint8Array, doc: ZipDocument, safeId: string, index: number) {
  try {
    const out = unzipSync(data, { filter: (f) => f.name === doc.entry });
    const bytes = out[doc.entry];
    if (!bytes) throw new Error('нет файла в архиве');
    const dest = new File(Paths.cache, extractedFileName(safeId, index, doc.extension));
    if (dest.exists) dest.delete();
    await dest.write(bytes);
    if (!(await dest.canPreview({ mimeType: doc.mimeType }))) {
      appAlert('Файл не открывается', `iPhone не умеет показывать такие файлы (.${doc.extension}).`);
      return;
    }
    await dest.preview({ title: doc.label, mimeType: doc.mimeType });
  } catch {
    appAlert('Не удалось открыть документ из архива', 'Архив на сайте может быть повреждён. Попробуйте открыть его на компьютере.');
  }
}

/**
 * ZIP с сайта (так выложены Еврокоды): скачиваем архив, достаём PDF (или Word) и показываем.
 * В архиве несколько документов (Еврокод и национальное приложение) — спрашиваем, какой открыть.
 */
async function openZip(url: string, title: string, fileId: string) {
  const safeId = fileId.replace(/[^a-z0-9.-]/gi, '-');
  let data: Uint8Array;
  let docs: ZipDocument[];
  try {
    const zip = await File.downloadFileAsync(url, new File(Paths.cache, `${safeId}.zip`), { idempotent: true });
    data = await zip.bytes();
    const names: string[] = [];
    // Первый проход — только имена, без распаковки.
    unzipSync(data, {
      filter: (f) => {
        names.push(f.name);
        return false;
      },
    });
    docs = pickDocuments(names);
  } catch {
    appAlert('Не удалось скачать архив', 'Проверьте подключение к интернету и попробуйте ещё раз.', [
      { text: 'Закрыть', style: 'cancel' },
      { text: 'Открыть в браузере', onPress: () => openInBrowser(url) },
    ]);
    return;
  }

  if (docs.length === 0) {
    appAlert('В архиве нет PDF или Word', 'Откройте архив на компьютере.', [
      { text: 'Закрыть', style: 'cancel' },
      { text: 'Скачать архив', onPress: () => openInBrowser(url) },
    ]);
    return;
  }
  if (docs.length === 1) {
    await previewExtracted(data, docs[0], safeId, 0);
    return;
  }
  appAlert(title, 'В архиве несколько документов. Что открыть?', [
    ...docs.slice(0, 4).map((d, i) => ({
      text: d.annex ? `${d.label} (нац. приложение)` : d.label,
      onPress: () => void previewExtracted(data, d, safeId, i),
    })),
    { text: 'Отмена', style: 'cancel' as const },
  ]);
}

export interface OpenLinkOptions {
  /** Заголовок в просмотрщике файла, например номер документа. */
  title?: string;
  /** Имя временного файла (латиница), например id документа. */
  fileId?: string;
}

export async function openLink(url: string, options: OpenLinkOptions = {}): Promise<void> {
  const openable = toOpenableUrl(url);
  if (openable === null) {
    appAlert(
      'Ссылка записана с ошибкой',
      `Эту ссылку нельзя открыть. Её нужно исправить в каталоге норм:\n\n${url}`,
    );
    return;
  }

  // Веб-версия: сайт норм не отвечает браузеру на проверку ссылки (CORS), а файлов на устройстве нет.
  // Открываем ссылку в новой вкладке: PDF браузер покажет сам, ZIP и Word скачаются.
  if (Platform.OS === 'web') {
    // Без флага noopener: с ним window.open всегда возвращает null. Связь с нашей вкладкой обрываем сами.
    const win = window.open(openable, '_blank');
    if (win) win.opener = null;
    else appAlert('Браузер не открыл вкладку', `Разрешите всплывающие окна для этого сайта или откройте ссылку вручную:\n\n${openable}`);
    return;
  }

  const check = await checkLink(openable);
  if (check === 'offline') {
    showOffline();
    return;
  }

  const plan = planOpen(check, openable);
  switch (plan.action) {
    case 'browser':
      await openInBrowser(openable);
      return;
    case 'file':
      await openAsFile(openable, plan.extension, plan.mimeType, options.title ?? 'Документ', options.fileId ?? 'source');
      return;
    case 'zip':
      await openZip(openable, options.title ?? 'Документ', options.fileId ?? 'source');
      return;
    case 'not-found':
      appAlert(
        'Документ по ссылке не найден',
        `Сайт ответил: страница удалена или перенесена (ошибка ${plan.status}). Ссылку нужно обновить в каталоге норм.`,
        [
          { text: 'Закрыть', style: 'cancel' },
          { text: 'Всё равно открыть', onPress: () => openInBrowser(openable) },
        ],
      );
      return;
    case 'server-error':
      appAlert(
        'Сайт сейчас не отвечает',
        `Ошибка на стороне сайта (${plan.status}). Попробуйте позже.`,
        [
          { text: 'Закрыть', style: 'cancel' },
          { text: 'Попробовать в браузере', onPress: () => openInBrowser(openable) },
        ],
      );
      return;
  }
}
