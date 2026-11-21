/**
 * Список калькуляторов. Новый калькулятор — одна строка:
 *   { calc: имяИзФайла, groups: 'all' },          // всем группам → блок «Общие»
 *   { calc: имяИзФайла, groups: ['rpzs', 'tgv'] }, // только этим группам → «Для вашей группы»
 * Коды групп — из data/schools.ts. Порядок строк = порядок в каталоге внутри темы.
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
import { TOPICS, type CalculatorDef, type TopicId } from './types';
import { unitsForce } from './units-force';
import { unitsLength } from './units-length';
import { unitsLineLoad } from './units-line-load';
import { unitsMoment } from './units-moment';
import { unitsPressure } from './units-pressure';

export interface RegistryEntry {
  calc: CalculatorDef;
  groups: 'all' | string[];
}

export const CALCULATORS: RegistryEntry[] = [
  { calc: beam, groups: 'all' },
  { calc: unitsForce, groups: 'all' },
  { calc: unitsPressure, groups: 'all' },
  { calc: unitsLineLoad, groups: 'all' },
  { calc: unitsMoment, groups: 'all' },
  { calc: unitsLength, groups: 'all' },
  { calc: areaRectangle, groups: 'all' },
  { calc: areaCircle, groups: 'all' },
  { calc: areaTrapezoid, groups: 'all' },
  { calc: concreteSlab, groups: 'all' },
  { calc: concreteStrip, groups: 'all' },
  { calc: concreteColumns, groups: 'all' },
  { calc: slope, groups: 'all' },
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
 * Каталог для группы: «Для вашей группы» (калькуляторы именно этой группы)
 * и «Общие» (groups: 'all'), оба по темам. Калькуляторы чужих групп не показываются.
 */
export function catalogFor(groupId: string): { forGroup: TopicGroup[]; general: TopicGroup[] } {
  const forGroup = CALCULATORS.filter((e) => e.groups !== 'all' && e.groups.includes(groupId)).map(
    (e) => e.calc,
  );
  const general = CALCULATORS.filter((e) => e.groups === 'all').map((e) => e.calc);
  return { forGroup: byTopic(forGroup), general: byTopic(general) };
}
