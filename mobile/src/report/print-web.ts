/**
 * PDF в веб-версии. expo-print в браузере печатает всю страницу приложения, а не отчёт,
 * а сохранить файл без «Поделиться» нельзя. Поэтому отчёт (готовый HTML) печатаем из скрытого
 * iframe: в окне печати браузера есть «Сохранить как PDF» (на iPhone — «Поделиться → Сохранить в Файлы»).
 * Заголовок документа = имя файла: его браузер предлагает как имя PDF.
 */

export type PrintResult = { ok: true; bytes: null } | { ok: false; message: string };

export function printHtmlInBrowser(html: string, fileName: string, doc: Document = document): Promise<PrintResult> {
  return new Promise((resolve) => {
    const iframe = doc.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.title = fileName;
    Object.assign(iframe.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) throw new Error('нет окна');
        win.document.title = fileName.replace(/\.pdf$/i, '');
        win.focus();
        win.print();
        resolve({ ok: true, bytes: null });
      } catch {
        resolve({ ok: false, message: 'Браузер не открыл окно печати. Попробуйте ещё раз или откройте отчёт в Safari/Chrome.' });
      } finally {
        // Окно печати модальное; убираем iframe позже, чтобы не оборвать печать.
        setTimeout(() => iframe.remove(), 60_000);
      }
    };
    iframe.srcdoc = html;
    doc.body.appendChild(iframe);
  });
}
