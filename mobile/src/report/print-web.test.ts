import { describe, expect, it } from 'vitest';

import { printHtmlInBrowser } from './print-web';

/** Поддельный document: iframe с contentWindow, который запоминает print(). */
function fakeDoc(opts: { printThrows?: boolean } = {}) {
  const calls = { print: 0, appended: 0, title: '' };
  const win = {
    document: { title: '' },
    focus: () => {},
    print: () => {
      if (opts.printThrows) throw new Error('blocked');
      calls.print++;
    },
  };
  const iframe: Record<string, unknown> = {
    style: {},
    setAttribute: () => {},
    remove: () => {},
    contentWindow: win,
  };
  const doc = {
    createElement: () => iframe,
    body: {
      appendChild: () => {
        calls.appended++;
        // Браузер загрузил srcdoc — вызывает onload.
        queueMicrotask(() => (iframe.onload as () => void)());
      },
    },
  } as unknown as Document;
  return { doc, calls, win, iframe };
}

describe('PDF в веб-версии: окно печати браузера', () => {
  it('отчёт печатается из скрытого iframe с его HTML; имя файла — заголовок документа', async () => {
    const { doc, calls, win, iframe } = fakeDoc();
    const r = await printHtmlInBrowser('<html><body>Отчёт</body></html>', 'Проверка — Балка 30Б1 25.11.2026.pdf', doc);
    expect(r).toEqual({ ok: true, bytes: null });
    expect(iframe.srcdoc).toBe('<html><body>Отчёт</body></html>');
    expect(calls.print).toBe(1);
    expect(win.document.title).toBe('Проверка — Балка 30Б1 25.11.2026');
  });

  it('браузер не дал печатать — понятное сообщение, а не падение', async () => {
    const { doc } = fakeDoc({ printThrows: true });
    const r = await printHtmlInBrowser('<p>x</p>', 'a.pdf', doc);
    expect(r.ok).toBe(false);
  });
});
