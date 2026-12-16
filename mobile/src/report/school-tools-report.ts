/**
 * PDF «Координаты» и «Лестница»: собирают данные для buildToolReportHtml из результатов ядра.
 * Чистые функции — их проверяют тесты.
 */

import { formatNumber, num } from '../calculators/engine';
import {
  directSteps,
  formatDeg,
  formatDms,
  inverseSteps,
  toHectares,
  type Point,
  type PolygonResult,
} from '../core/geodesy/coordinates';
import { blondelText, slopeRatioText, type StairsResult } from '../core/stairs/stairs';
import { buildToolReportHtml } from './tool-report';

const m3 = (x: number) => formatNumber(x, 3);

// ——— Координаты ———

export const COORDINATES_TITLE = 'Координаты: расстояния, углы, площадь';
export const COORDINATES_NOTES = [
  'Система координат геодезическая: X — на север, Y — на восток; дирекционный угол — от оси X по часовой стрелке.',
  'Площадь — по формуле Гаусса 2S = Σ Xᵢ·(Yᵢ₊₁ − Yᵢ₋₁).',
  'Учебный расчёт по формулам геодезии, не по нормам РК.',
];

/** «Стороны 1–2 и 3–4 пересекаются …». */
export function crossingWarnings(crossings: [number, number][], n: number): string[] {
  const side = (i: number) => `${i}–${(i % n) + 1}`;
  return crossings.map(
    ([a, b]) => `Стороны ${side(a)} и ${side(b)} пересекаются — площадь будет неверной. Проверьте порядок точек: обход по контуру.`,
  );
}

export function sideRows(r: PolygonResult): string[][] {
  return r.sides.map((s) => [
    `${s.from}–${s.to}`,
    m3(s.dx),
    m3(s.dy),
    m3(s.length),
    s.alpha === null ? '—' : formatDms(s.alpha),
    s.alpha === null ? '—' : formatDeg(s.alpha),
  ]);
}

export function coordinatesInverseReport(o: { points: Point[]; result: PolygonResult; date: Date; author?: string }): string {
  const { points, result: r } = o;
  const polygon = r.area !== null && r.perimeter !== null;
  const first = r.sides[0];
  return buildToolReportHtml({
    title: COORDINATES_TITLE,
    fileTitle: 'Координаты',
    summary: polygon
      ? {
          text: `Площадь ${formatNumber(r.area!, 2)} м² = ${formatNumber(toHectares(r.area!), 4)} га`,
          sub: `Периметр ${formatNumber(r.perimeter!, 3)} м · точек: ${points.length}`,
          tone: r.crossings.length > 0 ? 'fail' : 'info',
        }
      : {
          text: `Длина ${m3(first.length)} м, дирекционный угол ${first.alpha === null ? '—' : formatDms(first.alpha)}`,
          sub: 'Обратная геодезическая задача для двух точек',
          tone: 'info',
        },
    cards: polygon
      ? [
          { label: 'Площадь', value: formatNumber(r.area!, 2), unit: 'м²', cap: `${formatNumber(toHectares(r.area!), 4)} га` },
          { label: 'Периметр', value: formatNumber(r.perimeter!, 3), unit: 'м' },
          { label: 'Сторон', value: String(r.sides.length) },
        ]
      : [
          { label: 'Длина стороны', value: m3(first.length), unit: 'м' },
          {
            label: 'Дирекционный угол',
            value: first.alpha === null ? '—' : formatDms(first.alpha),
            cap: first.alpha === null ? 'точки совпадают' : formatDeg(first.alpha),
          },
        ],
    warnings: crossingWarnings(r.crossings, points.length),
    inputs: {
      title: 'Точки',
      head: ['№', 'X, м', 'Y, м'],
      rows: points.map((p, i) => [String(i + 1), m3(p.x), m3(p.y)]),
    },
    tables: [{ title: 'Стороны', head: ['Сторона', 'ΔX, м', 'ΔY, м', 'd, м', 'α', 'α, град'], rows: sideRows(r) }],
    steps: inverseSteps(points, r),
    notes: COORDINATES_NOTES,
    date: o.date,
    author: o.author,
  });
}

export function coordinatesDirectReport(o: { from: Point; length: number; alpha: number; to: Point; date: Date; author?: string }): string {
  return buildToolReportHtml({
    title: COORDINATES_TITLE,
    fileTitle: 'Координаты',
    summary: {
      text: `Точка 2: X = ${m3(o.to.x)} м, Y = ${m3(o.to.y)} м`,
      sub: 'Прямая геодезическая задача',
      tone: 'info',
    },
    cards: [
      { label: 'X₂', value: m3(o.to.x), unit: 'м' },
      { label: 'Y₂', value: m3(o.to.y), unit: 'м' },
    ],
    inputs: {
      title: 'Исходные данные',
      head: ['Параметр', 'Значение'],
      rows: [
        ['X₁, м', num(o.from.x)],
        ['Y₁, м', num(o.from.y)],
        ['Длина d, м', num(o.length)],
        ['Дирекционный угол α', `${formatDms(o.alpha)} (${formatDeg(o.alpha)})`],
      ],
    },
    steps: directSteps(o.from, o.length, o.alpha, o.to),
    notes: COORDINATES_NOTES.slice(0, 1).concat(COORDINATES_NOTES.slice(2)),
    date: o.date,
    author: o.author,
  });
}

// ——— Лестница ———

export const STAIRS_TITLE = 'Расчёт лестницы';
export const STAIRS_NOTES = [
  'Ширина проступи — по формуле Блонделя 2h + b = 630 мм (допустимо 600–640 мм).',
  'Горизонтальная проекция марша — n − 1 проступей: последний подъём выходит на площадку.',
  'Учебный расчёт по формуле, не по нормам РК.',
];

export function riserWarning(r: Pick<StairsResult, 'h' | 'riserInRange'>, min: number, max: number): string | null {
  return r.riserInRange ? null : `Высота ступени ${formatNumber(r.h, 1)} мм вне желаемых ${formatNumber(min, 1)}–${formatNumber(max, 1)} мм.`;
}

export function stairsReport(o: {
  floorHeight: number;
  riserMin: number;
  riserMax: number;
  result: StairsResult;
  date: Date;
  author?: string;
}): string {
  const r = o.result;
  const warn = riserWarning(r, o.riserMin, o.riserMax);
  return buildToolReportHtml({
    title: STAIRS_TITLE,
    fileTitle: 'Лестница',
    summary: {
      text: `${r.risers} подъёмов по ${formatNumber(r.h, 1)} мм, проступь ${formatNumber(r.b, 1)} мм`,
      sub: blondelText(r),
      tone: r.blondelOk ? 'ok' : 'fail',
    },
    cards: [
      { label: 'Подъёмов', value: String(r.risers), cap: `h = ${formatNumber(r.h, 1)} мм` },
      { label: 'Проступь b', value: formatNumber(r.b, 1), unit: 'мм' },
      { label: 'Уклон', value: `${formatNumber(r.slopeDeg, 1)}°`, cap: slopeRatioText(r.slopeRatio) },
      { label: 'Проекция марша', value: formatNumber(r.projection, 1), unit: 'мм', cap: `${r.treads} проступей` },
    ],
    warnings: warn ? [warn] : [],
    inputs: {
      title: 'Исходные данные',
      head: ['Параметр', 'Значение'],
      rows: [
        ['Высота этажа H, мм', num(o.floorHeight)],
        ['Желаемая высота ступени, мм', `${num(o.riserMin)}–${num(o.riserMax)}`],
      ],
    },
    steps: r.steps,
    notes: STAIRS_NOTES,
    date: o.date,
    author: o.author,
  });
}
