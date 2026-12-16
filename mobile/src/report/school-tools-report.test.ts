// PDF «Координаты» и «Лестница»: шапка, итог, таблицы, ход расчёта.
import { describe, expect, it } from 'vitest';
import { analyzePoints, COORDINATE_EXAMPLES, direct } from '../core/geodesy/coordinates';
import { calcStairs } from '../core/stairs/stairs';
import { coordinatesDirectReport, coordinatesInverseReport, crossingWarnings, stairsReport } from './school-tools-report';
import { toolReportFileName } from './tool-report';

const date = new Date(2026, 11, 16, 10, 30);

describe('PDF «Лестница»', () => {
  const r = calcStairs({ floorHeight: 3000, riserMin: 150, riserMax: 170 });
  if (!r.ok) throw new Error('расчёт не прошёл');
  const html = stairsReport({ floorHeight: 3000, riserMin: 150, riserMax: 170, result: r.result, date, author: 'Айгерим' });

  it('шапка: «Учебный расчёт по формуле», «Выполнил: Имя» без школы и курса', () => {
    expect(html).toContain('Расчёт лестницы');
    expect(html).toContain('Учебный расчёт по формуле · 16.12.2026, 10:30');
    expect(html).toContain('<div>Выполнил: Айгерим</div>');
    expect(html).not.toContain('по нормам РК</div>');
  });

  it('итог, допуск 2h + b, уклон, ход расчёта, пометки', () => {
    expect(html).toContain('18 подъёмов по 166,7 мм, проступь 296,7 мм');
    expect(html).toContain('2h + b = 630 мм — в допуске 600–640');
    expect(html).toContain('29,3°');
    expect(html).toContain('1 : 1,78');
    expect(html).toContain('5043,3');
    expect(html).toContain('<h2>Ход расчёта</h2>');
    expect((html.match(/class="step"/g) ?? []).length).toBe(7);
    expect(html).toContain('формуле Блонделя');
    expect(html).toContain('Предварительный расчёт, не заменяет проверку инженером');
  });

  it('без имени — строки «Выполнил» нет; имя файла', () => {
    const anon = stairsReport({ floorHeight: 3000, riserMin: 150, riserMax: 170, result: r.result, date });
    expect(anon).not.toContain('Выполнил');
    expect(toolReportFileName('Лестница', date)).toBe('Расчёт — Лестница 16.12.2026.pdf');
  });
});

describe('PDF «Координаты»', () => {
  const pts = COORDINATE_EXAMPLES[1].points;
  const html = coordinatesInverseReport({ points: pts, result: analyzePoints(pts), date, author: 'Айгерим' });

  it('площадь, гектары, таблица точек и сторон, углы в °′″', () => {
    expect(html).toContain('Учебный расчёт по формуле');
    expect(html).toContain('Площадь 13\u00a0650 м² = 1,365 га'); // тысячи — неразрывный пробел
    expect(html).toContain('<h2>Точки</h2>');
    expect(html).toContain('<h2>Стороны</h2>');
    expect(html).toContain('36°52′12″');
    expect(html).toContain('<div>Выполнил: Айгерим</div>');
  });

  it('пересечение сторон — предупреждение', () => {
    const bow = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
    expect(crossingWarnings([[1, 3]], 4)[0]).toContain('Стороны 1–2 и 3–4 пересекаются');
    const bad = coordinatesInverseReport({ points: bow, result: analyzePoints(bow), date });
    expect(bad).toContain('Стороны 1–2 и 3–4 пересекаются');
    expect(bad).toContain('banner fail');
  });

  it('две точки — длина и угол, без площади', () => {
    const two = [{ x: 0, y: 0 }, { x: 3, y: 4 }];
    const h = coordinatesInverseReport({ points: two, result: analyzePoints(two), date });
    expect(h).toContain('Длина 5 м');
    expect(h).not.toContain('<b>Площадь</b>');
  });

  it('прямая задача: координаты второй точки', () => {
    const from = { x: 100, y: 200 };
    const to = direct(from, 100, 36.8699);
    const h = coordinatesDirectReport({ from, length: 100, alpha: 36.8699, to, date });
    expect(h).toContain('Прямая геодезическая задача');
    expect(h).toContain('Точка 2: X = 180');
  });
});
