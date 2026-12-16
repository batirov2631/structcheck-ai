/**
 * Список калькуляторов. Новый калькулятор — одна строка:
 *   { calc: имяИзФайла, schools: 'all' },                    // всем школам → блок «Общие»
 *   { calc: имяИзФайла, schools: ['construction'] },         // только этой школе → сверху
 * Коды школ — из data/schools.ts. Порядок строк = порядок в каталоге внутри темы.
 *
 * Расчёты по нормам (коэффициенты, таблицы) сюда добавляются только после того,
 * как автор даст текст документа (см. CLAUDE.md, правило 2).
 */

import { areaCircle } from './area-circle';
import { areaRectangle } from './area-rectangle';
import { areaTrapezoid } from './area-trapezoid';
import { beam } from './beam';
import { concreteColumns } from './concrete-columns';
import { concreteSlab } from './concrete-slab';
import { concreteStrip } from './concrete-strip';
import { slope } from './slope';
import type { SchoolId } from '../data/schools';
import { TOPICS, type CalculatorDef, type TopicId } from './types';
import { unitsForce } from './units-force';
import { unitsLength } from './units-length';
import { unitsLineLoad } from './units-line-load';
import { unitsMoment } from './units-moment';
import { unitsPressure } from './units-pressure';

export interface RegistryEntry {
  calc: CalculatorDef;
  schools: 'all' | SchoolId[];
}

export const CALCULATORS: RegistryEntry[] = [
  { calc: beam, schools: 'all' },
  { calc: unitsForce, schools: 'all' },
  { calc: unitsPressure, schools: 'all' },
  { calc: unitsLineLoad, schools: 'all' },
  { calc: unitsMoment, schools: 'all' },
  { calc: unitsLength, schools: 'all' },
  { calc: areaRectangle, schools: 'all' },
  { calc: areaCircle, schools: 'all' },
  { calc: areaTrapezoid, schools: 'all' },
  { calc: concreteSlab, schools: 'all' },
  { calc: concreteStrip, schools: 'all' },
  { calc: concreteColumns, schools: 'all' },
  { calc: slope, schools: 'all' },
];

export function findCalculator(id: string): CalculatorDef | undefined {
  return CALCULATORS.find((e) => e.calc.id === id)?.calc;
}

export interface TopicGroup {
  topic: { id: TopicId; name: string };
  calcs: CalculatorDef[];
}

function byTopic(calcs: CalculatorDef[]): TopicGroup[] {
  return TOPICS.map((topic) => ({ topic, calcs: calcs.filter((c) => c.topic === topic.id) })).filter(
    (g) => g.calcs.length > 0,
  );
}

/**
 * Каталог для школы: «Для вашей школы» (калькуляторы именно этой школы)
 * и «Общие» (schools: 'all'), оба по темам. Калькуляторы чужих школ не показываются.
 */
export function catalogFor(schoolId: string): { forSchool: TopicGroup[]; general: TopicGroup[] } {
  const forSchool = CALCULATORS.filter((e) => e.schools !== 'all' && (e.schools as string[]).includes(schoolId)).map(
    (e) => e.calc,
  );
  const general = CALCULATORS.filter((e) => e.schools === 'all').map((e) => e.calc);
  return { forSchool: byTopic(forSchool), general: byTopic(general) };
}

/** Темы каталога одной сеткой плиток: сначала калькуляторы школы, затем общие; одна тема — одна плитка. */
export function topicTiles(schoolId: string): TopicGroup[] {
  const { forSchool, general } = catalogFor(schoolId);
  const tiles: TopicGroup[] = [];
  for (const g of [...forSchool, ...general]) {
    const same = tiles.find((t) => t.topic.id === g.topic.id);
    if (same) same.calcs.push(...g.calcs.filter((c) => !same.calcs.includes(c)));
    else tiles.push({ topic: g.topic, calcs: [...g.calcs] });
  }
  return tiles;
}

/** Для поиска: нижний регистр, ё → е, лишние пробелы убраны. */
function norm(text: string): string {
  return text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}

/** Поиск по калькуляторам школы: каждое слово запроса — в названии, описании или теме. */
export function searchCalculators(schoolId: string, query: string): CalculatorDef[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  return topicTiles(schoolId)
    .flatMap((t) => t.calcs.map((c) => ({ c, hay: norm(`${c.title} ${c.description} ${t.topic.name}`) })))
    .filter(({ hay }) => words.every((w) => hay.includes(w)))
    .map(({ c }) => c);
}

/** «1 расчёт», «2 расчёта», «5 расчётов», «11 расчётов». */
export function calcCountLabel(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? 'расчёт' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'расчёта' : 'расчётов';
  return `${n} ${word}`;
}
