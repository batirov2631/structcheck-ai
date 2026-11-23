import { describe, expect, it } from 'vitest';
import { planOpen } from './open-plan';

// Ответы сайтов — такие, какие реально пришли при проверке ссылок каталога 21.11.2026.
describe('как открыть ссылку-источник', () => {
  it('Word (.doc) с gov.kz → скачать и открыть в просмотрщике', () => {
    expect(
      planOpen(
        { status: 206, contentType: 'application/msword', disposition: '' },
        'https://www.gov.kz/uploads/2020/2/17/f61d_original.51200.doc',
      ),
    ).toEqual({ action: 'file', extension: 'doc', mimeType: 'application/msword' });
  });

  it('ZIP с ЕГФНТД (Еврокоды) → достать документ из архива', () => {
    expect(planOpen({ status: 200, contentType: 'application/zip', disposition: '' }, 'https://new-shop.ksm.kz/media/egfntd/ntdgo/126-8.zip')).toEqual({
      action: 'zip',
    });
    // тип не указан — по расширению в адресе
    expect(planOpen({ status: 200, contentType: '', disposition: '' }, 'https://x.kz/a/23.zip')).toEqual({ action: 'zip' });
    // архив удалён — всё равно «не найдено», а не попытка распаковать
    expect(planOpen({ status: 404, contentType: 'text/html', disposition: '' }, 'https://x.kz/a/23.zip').action).toBe('not-found');
  });

  it('PDF «как вложение» с ecoportal.kz → скачать и открыть в просмотрщике', () => {
    expect(
      planOpen(
        {
          status: 200,
          contentType: 'application/pdf',
          disposition: 'attachment; filename="SP_RK_2.04-01-2017.pdf"',
        },
        'https://ecoportal.kz/Disscusion/DisHearings/LoadFile/119329',
      ),
    ).toEqual({ action: 'file', extension: 'pdf', mimeType: 'application/pdf' });
  });

  it('обычный PDF (kazniisa.kz) → встроенный браузер', () => {
    expect(
      planOpen({ status: 206, contentType: 'application/pdf', disposition: '' }, 'https://kazniisa.kz/x.pdf'),
    ).toEqual({ action: 'browser' });
  });

  it('веб-страница → встроенный браузер', () => {
    expect(
      planOpen({ status: 200, contentType: 'text/html; charset=utf-8', disposition: '' }, 'https://prg.kz/doc'),
    ).toEqual({ action: 'browser' });
  });

  it('404 (ksm.kz, страница удалена) → сообщение «не найдено»', () => {
    expect(
      planOpen({ status: 404, contentType: 'text/html', disposition: '' }, 'https://new-shop.ksm.kz/x/'),
    ).toEqual({ action: 'not-found', status: 404 });
  });

  it('500 (сайт сломался) → сообщение «сайт не отвечает»', () => {
    expect(
      planOpen({ status: 500, contentType: 'text/html', disposition: '' }, 'https://ecoportal.kz/x'),
    ).toEqual({ action: 'server-error', status: 500 });
  });

  it('тип не указан, но в адресе .docx → просмотрщик', () => {
    expect(
      planOpen({ status: 200, contentType: 'application/octet-stream', disposition: '' }, 'https://a.kz/f.docx'),
    ).toMatchObject({ action: 'file', extension: 'docx' });
  });

  it('проверка не удалась (код 0, тип неизвестен) → пусть попробует браузер', () => {
    expect(planOpen({ status: 0, contentType: '', disposition: '' }, 'https://a.kz/page')).toEqual({
      action: 'browser',
    });
  });

  it('403 (сайт не пускает проверку) → браузер всё равно пробует', () => {
    expect(planOpen({ status: 403, contentType: 'text/html', disposition: '' }, 'https://a.kz/')).toEqual({
      action: 'browser',
    });
  });
});
