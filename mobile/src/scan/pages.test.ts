import { describe, expect, it } from 'vitest';
import {
  addPages,
  applyMatrix,
  buildScanHtml,
  clampCrop,
  cropToPixels,
  defaultScanName,
  documentMatrix,
  estimatePdfBytes,
  formatBytes,
  isFullCrop,
  MAX_PAGES,
  movePage,
  OCR_PDF_NOTE,
  removePage,
  rotateCropCw,
  rotateCw,
  rotatedSize,
  scanFileName,
  type ScanPage,
} from './pages';

function page(id: string): ScanPage {
  return {
    id,
    sourceUri: `file://${id}.jpg`,
    sourceWidth: 1500,
    sourceHeight: 2000,
    rotation: 0,
    crop: null,
    filter: 'none',
    renderedUri: `file://${id}.jpg`,
    renderedWidth: 1500,
    renderedHeight: 2000,
    text: null,
    textInPdf: false,
  };
}

describe('страницы', () => {
  it('не больше 30: лишние не добавляются, сообщаем сколько', () => {
    const many = Array.from({ length: 28 }, (_, i) => page(`p${i}`));
    const r = addPages(many, [page('a'), page('b'), page('c'), page('d')]);
    expect(r.pages).toHaveLength(MAX_PAGES);
    expect(r.rejected).toBe(2);
    expect(MAX_PAGES).toBe(30);
  });

  it('перестановка: вниз, вверх, за край', () => {
    const ids = ['a', 'b', 'c', 'd'];
    expect(movePage(ids, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(movePage(ids, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(movePage(ids, 1, 99)).toEqual(['a', 'c', 'd', 'b']);
    expect(movePage(ids, 2, 2)).toEqual(ids);
  });

  it('удаление', () => {
    expect(removePage([page('a'), page('b')], 'a').map((p) => p.id)).toEqual(['b']);
  });
});

describe('поворот и обрезка', () => {
  it('поворот 0 → 90 → 180 → 270 → 0', () => {
    expect([0, 90, 180, 270].map((r) => rotateCw(r as 0))).toEqual([90, 180, 270, 0]);
  });

  it('размер после поворота', () => {
    expect(rotatedSize(1500, 2000, 90)).toEqual({ width: 2000, height: 1500 });
    expect(rotatedSize(1500, 2000, 180)).toEqual({ width: 1500, height: 2000 });
  });

  it('рамка обрезки поворачивается вместе с фото; 4 поворота — исходная рамка', () => {
    const c = { x: 0.1, y: 0.2, w: 0.5, h: 0.3 };
    // верхний левый угол (0,1; 0,2) после поворота по часовой оказывается справа сверху
    expect(rotateCropCw(c)).toEqual({ x: 0.5, y: 0.1, w: 0.3, h: 0.5 });
    let r = c as typeof c | null;
    for (let i = 0; i < 4; i++) r = rotateCropCw(r);
    expect(r!.x).toBeCloseTo(c.x, 12);
    expect(r!.y).toBeCloseTo(c.y, 12);
    expect(r!.w).toBeCloseTo(c.w, 12);
    expect(r!.h).toBeCloseTo(c.h, 12);
    expect(rotateCropCw(null)).toBeNull();
  });

  it('рамка в пикселях — целые и внутри картинки', () => {
    expect(cropToPixels({ x: 0.1, y: 0.25, w: 0.5, h: 0.5 }, 2000, 1000)).toEqual({
      originX: 200,
      originY: 250,
      width: 1000,
      height: 500,
    });
    const edge = cropToPixels({ x: 0.9, y: 0.9, w: 0.5, h: 0.5 }, 100, 100);
    expect(edge.originX + edge.width).toBeLessThanOrEqual(100);
    expect(edge.originY + edge.height).toBeLessThanOrEqual(100);
  });

  it('рамка «на всё фото» — это без обрезки; слишком маленькая и за краем — исправляется', () => {
    expect(isFullCrop({ x: 0, y: 0, w: 1, h: 1 })).toBe(true);
    expect(isFullCrop({ x: 0.1, y: 0, w: 0.9, h: 1 })).toBe(false);
    const fixed = clampCrop({ x: -0.2, y: 0.99, w: 0.01, h: 2 });
    expect(fixed.x).toBe(0);
    expect(fixed.y).toBeCloseTo(0.95, 12);
    expect(fixed.w).toBeCloseTo(0.05, 12);
    expect(fixed.h).toBeCloseTo(0.05, 12);
  });
});

describe('фильтр «Документ»', () => {
  const m = documentMatrix();

  it('цветное становится серым (R = G = B)', () => {
    const [r, g, b] = applyMatrix(m, 0.8, 0.3, 0.2);
    expect(r).toBeCloseTo(g, 12);
    expect(g).toBeCloseTo(b, 12);
  });

  it('светло-серая бумага → белая, тёмно-серый текст → темнее', () => {
    expect(applyMatrix(m, 0.85, 0.85, 0.85)[0]).toBe(1);
    expect(applyMatrix(m, 0.3, 0.3, 0.3)[0]).toBeLessThan(0.3);
  });

  it('прозрачность не трогаем', () => {
    expect(m.slice(15)).toEqual([0, 0, 0, 1, 0]);
    expect(m).toHaveLength(20);
  });
});

describe('PDF', () => {
  it('каждая картинка — отдельный лист A4 с полями, вписана без обрезки', () => {
    const html = buildScanHtml([{ dataUri: 'data:image/jpeg;base64,AAA' }, { dataUri: 'data:image/jpeg;base64,BBB' }]);
    expect(html.match(/<section class="page">/g)).toHaveLength(2);
    expect(html).toContain('@page { size: A4; margin: 0; }');
    expect(html).toContain('padding: 10mm');
    expect(html).toContain('object-fit: contain');
    expect(html).toContain('page-break-after: always');
    expect(html).toContain('alt="Страница 2"');
  });

  it('распознанный текст — отдельным листом после фото, с пометкой и без HTML-вставок', () => {
    const html = buildScanHtml([
      { dataUri: 'data:image/jpeg;base64,AAA', text: 'Строка 1\n<b>σ ≤ R</b> & "кавычки"' },
      { dataUri: 'data:image/jpeg;base64,BBB', text: '   ' },
      { dataUri: 'data:image/jpeg;base64,CCC' },
    ]);
    expect(html.match(/<section class="page">/g)).toHaveLength(3);
    expect(html.match(/<section class="text">/g)).toHaveLength(1);
    expect(html.indexOf('Текст страницы 1')).toBeGreaterThan(html.indexOf('alt="Страница 1"'));
    expect(html.indexOf('Текст страницы 1')).toBeLessThan(html.indexOf('alt="Страница 2"'));
    expect(html).toContain(OCR_PDF_NOTE);
    expect(html).toContain('&lt;b&gt;σ ≤ R&lt;/b&gt; &amp; &quot;кавычки&quot;');
    expect(html).not.toContain('<b>');
    expect(html).toContain('white-space: pre-wrap');
  });

  it('имя файла: по умолчанию «Скан ДД.ММ.ГГГГ», своё — без запрещённых символов', () => {
    const d = new Date(2026, 10, 23);
    expect(scanFileName('', d)).toBe('Скан 23.11.2026.pdf');
    expect(defaultScanName(d)).toBe('Скан 23.11.2026');
    expect(scanFileName('  Конспект: лекция 5 / металлы ', d)).toBe('Конспект- лекция 5 - металлы.pdf');
    expect(scanFileName('Методичка.pdf', d)).toBe('Методичка.pdf');
  });

  it('оценка размера и подписи', () => {
    // 10 страниц по ~600 КБ в base64 (≈ 450 КБ данных) ≈ 4,4 МБ
    const est = estimatePdfBytes(Array(10).fill(600 * 1024));
    expect(est).toBeGreaterThan(4.3 * 1024 * 1024);
    expect(est).toBeLessThan(4.6 * 1024 * 1024);
    expect(formatBytes(6.2 * 1024 * 1024)).toBe('6,2 МБ');
    expect(formatBytes(850 * 1024)).toBe('850 КБ');
  });
});
