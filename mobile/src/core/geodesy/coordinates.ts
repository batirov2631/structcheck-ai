/**
 * «Координаты: расстояния, углы, площадь» — учебный расчёт по формулам геодезии (не по нормам).
 * Система координат геодезическая: ось X — на север, ось Y — на восток; дирекционный угол α
 * отсчитывается от оси X по ходу часовой стрелки, 0–360°.
 *
 *  - Обратная геодезическая задача: d = √(ΔX² + ΔY²), α = arctan(ΔY / ΔX) с учётом четверти.
 *  - Прямая задача: X₂ = X₁ + d·cos α, Y₂ = Y₁ + d·sin α.
 *  - Площадь по формуле Гаусса: 2S = Σ Xᵢ·(Yᵢ₊₁ − Yᵢ₋₁), S — по модулю.
 *
 * Чистые функции без React — их проверяют тесты на примерах, посчитанных вручную.
 */

import { frac, type CalcStep } from '../../calculators/formula';
import { formatNumber, num } from '../../calculators/engine';

export interface Point {
  x: number;
  y: number;
}

/** Градусы, минуты, секунды (секунды — целые, с переносом 60″ → 1′). */
export interface Dms {
  deg: number;
  min: number;
  sec: number;
}

const RAD = Math.PI / 180;

/** Угол в диапазон 0 ≤ α < 360. */
export function normalizeDeg(a: number): number {
  const r = a % 360;
  const n = r < 0 ? r + 360 : r;
  return n >= 360 - 1e-12 ? 0 : n;
}

export function toDms(deg: number): Dms {
  const total = Math.round(normalizeDeg(deg) * 3600);
  const t = total >= 360 * 3600 ? 0 : total;
  return { deg: Math.floor(t / 3600), min: Math.floor((t % 3600) / 60), sec: t % 60 };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** «36°52′12″». */
export function formatDms(deg: number): string {
  const d = toDms(deg);
  return `${d.deg}°${pad2(d.min)}′${pad2(d.sec)}″`;
}

/** «36,8699°» — десятичные градусы, 4 знака. */
export function formatDeg(deg: number): string {
  return `${formatNumber(deg, 4)}°`;
}

/**
 * Угол из текста: «36,8699», «36°52′12″», «36 52 12», «36°52'12"», «36-52-12».
 * Минуты и секунды — меньше 60. Неверный ввод — NaN.
 */
export function parseAngle(text: string): number {
  const t = text.trim().replace(/,/g, '.');
  if (t === '') return NaN;
  if (/^[-+]?(\d+\.?\d*|\.\d+)°?$/.test(t)) return Number(t.replace('°', ''));
  const m = /^(\d+)\s*[°\s-]\s*(\d+(?:\.\d+)?)\s*['′\s-]?\s*(?:(\d+(?:\.\d+)?)\s*["″]?)?$/.exec(t);
  if (!m) return NaN;
  const d = Number(m[1]);
  const min = Number(m[2]);
  const sec = m[3] === undefined ? 0 : Number(m[3]);
  if (min >= 60 || sec >= 60) return NaN;
  return d + min / 60 + sec / 3600;
}

export interface Side {
  /** Номера точек (с 1): 1 → 2. */
  from: number;
  to: number;
  dx: number;
  dy: number;
  length: number;
  /** Дирекционный угол, градусы; null — точки совпадают, угол не определён. */
  alpha: number | null;
}

/** Обратная геодезическая задача для двух точек. */
export function inverse(a: Point, b: Point): { dx: number; dy: number; length: number; alpha: number | null } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const alpha = length === 0 ? null : normalizeDeg(Math.atan2(dy, dx) / RAD);
  return { dx, dy, length, alpha };
}

/** Прямая геодезическая задача. */
export function direct(a: Point, length: number, alphaDeg: number): Point {
  return { x: a.x + length * Math.cos(alphaDeg * RAD), y: a.y + length * Math.sin(alphaDeg * RAD) };
}

/** Стороны хода: соседние точки; при 3 и более точках — и замыкающая n → 1. */
export function sidesOf(points: readonly Point[]): Side[] {
  const n = points.length;
  const count = n >= 3 ? n : n - 1;
  const sides: Side[] = [];
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % n;
    sides.push({ from: i + 1, to: j + 1, ...inverse(points[i], points[j]) });
  }
  return sides;
}

/** Удвоенная площадь со знаком: Σ Xᵢ·(Yᵢ₊₁ − Yᵢ₋₁). */
export function doubleAreaSigned(points: readonly Point[]): number {
  const n = points.length;
  let s = 0;
  for (let i = 0; i < n; i++) s += points[i].x * (points[(i + 1) % n].y - points[(i - 1 + n) % n].y);
  return s;
}

/** Площадь многоугольника по формуле Гаусса, м². */
export function gaussArea(points: readonly Point[]): number {
  return Math.abs(doubleAreaSigned(points)) / 2;
}

function orient(a: Point, b: Point, c: Point): number {
  const v = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const scale = Math.max(1, Math.abs(b.x - a.x) + Math.abs(b.y - a.y)) * Math.max(1, Math.abs(c.x - a.x) + Math.abs(c.y - a.y));
  return Math.abs(v) <= 1e-12 * scale ? 0 : Math.sign(v);
}

function onSegment(a: Point, b: Point, p: Point): boolean {
  return Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y);
}

/** Пересекаются ли отрезки ab и cd (касание и наложение — тоже пересечение). */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a, b, c)) return true;
  if (o2 === 0 && onSegment(a, b, d)) return true;
  if (o3 === 0 && onSegment(c, d, a)) return true;
  if (o4 === 0 && onSegment(c, d, b)) return true;
  return false;
}

/** Пары несоседних сторон замкнутого контура, которые пересекаются: [[1, 3], …] — номера сторон с 1. */
export function crossingSides(points: readonly Point[]): [number, number][] {
  const n = points.length;
  if (n < 4) return [];
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // соседние через замыкание
      if (segmentsIntersect(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n])) out.push([i + 1, j + 1]);
    }
  }
  return out;
}

export interface PolygonResult {
  sides: Side[];
  /** Есть только при 3 и более точках. */
  area: number | null;
  perimeter: number | null;
  crossings: [number, number][];
}

export function analyzePoints(points: readonly Point[]): PolygonResult {
  const sides = sidesOf(points);
  if (points.length < 3) return { sides, area: null, perimeter: null, crossings: [] };
  return {
    sides,
    area: gaussArea(points),
    perimeter: sides.reduce((s, x) => s + x.length, 0),
    crossings: crossingSides(points),
  };
}

/** Гектары из м². */
export const toHectares = (m2: number) => m2 / 10000;

// ——— Разбор ввода ———

export interface PointRow {
  x: string;
  y: string;
}

export type ParsedPoints =
  | { ok: true; points: Point[] }
  | { ok: false; errors: Record<string, string>; message?: string };

/** Ключ ошибки поля: «2.x» — точка 2, координата X. */
export function parsePointRows(rows: readonly PointRow[], parse: (s: string) => number): ParsedPoints {
  const errors: Record<string, string> = {};
  const points: Point[] = [];
  rows.forEach((r, i) => {
    const x = parse(r.x);
    const y = parse(r.y);
    if (r.x.trim() === '') errors[`${i + 1}.x`] = 'Введите X';
    else if (!Number.isFinite(x)) errors[`${i + 1}.x`] = 'Число, например 125,40';
    if (r.y.trim() === '') errors[`${i + 1}.y`] = 'Введите Y';
    else if (!Number.isFinite(y)) errors[`${i + 1}.y`] = 'Число, например 125,40';
    points.push({ x, y });
  });
  if (rows.length < 2) return { ok: false, errors, message: 'Нужно не меньше двух точек' };
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, points };
}

// ——— Ход расчёта ———

const m = (x: number) => `${num(x)} м`;

/** Ход расчёта обратной задачи и площади — для экрана и PDF. */
export function inverseSteps(points: readonly Point[], r: PolygonResult): CalcStep[] {
  const steps: CalcStep[] = [];
  for (const s of r.sides) {
    const a = points[s.from - 1];
    const b = points[s.to - 1];
    steps.push({
      title: `Сторона ${s.from}–${s.to}: длина`,
      formula: [`ΔX = X${s.to} − X${s.from},  ΔY = Y${s.to} − Y${s.from},  d = √(ΔX² + ΔY²)`],
      substituted: [
        `ΔX = ${num(b.x)} − ${num(a.x)} = ${num(s.dx)},  ΔY = ${num(b.y)} − ${num(a.y)} = ${num(s.dy)},  d = √(${num(s.dx)}² + ${num(s.dy)}²)`,
      ],
      value: s.length,
      unit: 'м',
      digits: 3,
    });
    if (s.alpha !== null) {
      steps.push({
        title: `Сторона ${s.from}–${s.to}: дирекционный угол`,
        formula: ['α = arctan', frac('ΔY', 'ΔX'), ' с учётом четверти (знаков ΔX и ΔY)'],
        substituted: ['α = arctan', frac(num(s.dy), num(s.dx)), ` → ${formatDms(s.alpha)}`],
        value: s.alpha,
        unit: '°',
        digits: 4,
      });
    }
  }
  if (r.area !== null && r.perimeter !== null) {
    const n = points.length;
    const terms = points.map((p, i) => `${num(p.x)}·(${num(points[(i + 1) % n].y)} − ${num(points[(i - 1 + n) % n].y)})`);
    const twice = doubleAreaSigned(points);
    steps.push({
      title: 'Удвоенная площадь по формуле Гаусса',
      formula: ['2S = Σ Xᵢ·(Yᵢ₊₁ − Yᵢ₋₁)'],
      substituted: [`2S = ${terms.join(' + ')}`],
      value: twice,
      unit: 'м²',
      digits: 3,
    });
    steps.push({
      title: 'Площадь',
      formula: ['S = ', frac('|2S|', '2')],
      substituted: ['S = ', frac(`|${num(twice)}|`, '2')],
      value: r.area,
      unit: 'м²',
      digits: 3,
    });
    steps.push({
      title: 'Площадь в гектарах',
      formula: ['S = ', frac('S, м²', '10 000')],
      substituted: ['S = ', frac(num(r.area), '10 000')],
      value: toHectares(r.area),
      unit: 'га',
      digits: 4,
    });
    steps.push({
      title: 'Периметр',
      formula: ['P = Σ d'],
      substituted: [`P = ${r.sides.map((s) => num(s.length)).join(' + ')}`],
      value: r.perimeter,
      unit: 'м',
      digits: 3,
    });
  }
  return steps;
}

/** Ход расчёта прямой задачи. */
export function directSteps(a: Point, length: number, alphaDeg: number, b: Point): CalcStep[] {
  return [
    {
      title: 'Приращение ΔX',
      formula: ['ΔX = d · cos α'],
      substituted: [`ΔX = ${num(length)} · cos ${formatDms(alphaDeg)}`],
      value: b.x - a.x,
      unit: 'м',
      digits: 3,
    },
    {
      title: 'Приращение ΔY',
      formula: ['ΔY = d · sin α'],
      substituted: [`ΔY = ${num(length)} · sin ${formatDms(alphaDeg)}`],
      value: b.y - a.y,
      unit: 'м',
      digits: 3,
    },
    {
      title: 'Координата X₂',
      formula: ['X₂ = X₁ + ΔX'],
      substituted: [`X₂ = ${m(a.x)} + ${m(b.x - a.x)}`],
      value: b.x,
      unit: 'м',
      digits: 3,
    },
    {
      title: 'Координата Y₂',
      formula: ['Y₂ = Y₁ + ΔY'],
      substituted: [`Y₂ = ${m(a.y)} + ${m(b.y - a.y)}`],
      value: b.y,
      unit: 'м',
      digits: 3,
    },
  ];
}

// ——— Примеры («Заполнить → Пример») ———

export interface CoordinatesExample {
  id: string;
  title: string;
  caption: string;
  points: Point[];
}

export const COORDINATE_EXAMPLES: CoordinatesExample[] = [
  {
    id: 'rectangle',
    title: 'Прямоугольник 100 × 50 м',
    caption: 'Площадь 5000 м² = 0,5 га, периметр 300 м',
    points: [
      { x: 0, y: 0 },
      { x: 0, y: 100 },
      { x: 50, y: 100 },
      { x: 50, y: 0 },
    ],
  },
  {
    id: 'irregular',
    title: 'Неправильный участок, 5 точек',
    caption: 'Площадь 13 650 м² = 1,365 га',
    points: [
      { x: 100, y: 200 },
      { x: 180, y: 260 },
      { x: 150, y: 350 },
      { x: 60, y: 330 },
      { x: 40, y: 250 },
    ],
  },
];

/** Пример прямой задачи: от точки 1 неправильного участка к точке 2. */
export const DIRECT_EXAMPLE = { x: '100', y: '200', length: '100', alpha: '36°52′12″' };
