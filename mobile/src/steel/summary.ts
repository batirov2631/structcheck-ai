/**
 * Сводка проверки балки для экрана и PDF: по каждой проверке ✅/❌, процент использования и строка с числами.
 * Чистые функции — их проверяют тесты.
 */

import type { SteelBeamResult } from '../core/beam/steelBeam';

export type CheckStatus = 'ok' | 'fail' | 'none';

export interface CheckRow {
  key: 'bending' | 'shear' | 'deflection';
  title: string;
  status: CheckStatus;
  /** Процент использования (MEd/MRd·100), округлённый; null — не проверялось. */
  percent: number | null;
  detail: string;
}

/** 412,8 */
export function fmt(n: number, digits = 1): string {
  return n.toFixed(digits).replace('.', ',');
}

export function statusIcon(s: CheckStatus): string {
  return s === 'ok' ? '✅' : s === 'fail' ? '❌' : '—';
}

export function checkRows(r: SteelBeamResult): CheckRow[] {
  // Расчёт остановлен до проверок (класс 4, толщина > 80 мм): проверок нет.
  const computed = r.sectionClass !== null && r.sectionClass !== 4 && r.fy !== null;
  const rows: CheckRow[] = [];

  rows.push(
    computed
      ? {
          key: 'bending',
          title: 'Изгиб',
          status: r.bending.ok ? 'ok' : 'fail',
          percent: Math.round(r.bending.utilization * 100),
          detail: `MEd = ${fmt(r.MEd_kNm)} кН·м; ${r.bending.reducedByShear ? 'M,Rd с учётом среза' : 'Mc,Rd'} = ${fmt(r.bending.resistance)} кН·м`,
        }
      : { key: 'bending', title: 'Изгиб', status: 'none', percent: null, detail: 'Не проверено' },
  );
  rows.push(
    computed
      ? {
          key: 'shear',
          title: 'Срез',
          status: r.shear.ok ? 'ok' : 'fail',
          percent: Math.round(r.shear.utilization * 100),
          detail: `VEd = ${fmt(r.VEd_kN)} кН; Vpl,Rd = ${fmt(r.shear.resistance)} кН`,
        }
      : { key: 'shear', title: 'Срез', status: 'none', percent: null, detail: 'Не проверено' },
  );

  const d = r.deflection;
  rows.push(
    !computed
      ? { key: 'deflection', title: 'Прогиб', status: 'none', percent: null, detail: 'Не проверено' }
      : d.limit === null || d.utilization === null
        ? {
            key: 'deflection',
            title: 'Прогиб',
            status: 'none',
            percent: null,
            detail: `w = ${fmt(d.value, 2)} мм; допустимый прогиб не задан — не проверено`,
          }
        : {
            key: 'deflection',
            title: 'Прогиб',
            status: d.ok ? 'ok' : 'fail',
            percent: Math.round(d.utilization * 100),
            detail: `w = ${fmt(d.value, 2)} мм; допустимый ${fmt(d.limit, 2)} мм`,
          },
  );
  return rows;
}

export function verdictText(r: SteelBeamResult): string {
  return r.verdict === 'ok'
    ? 'Балка проходит проверки'
    : r.verdict === 'fail'
      ? 'Балка не проходит проверку'
      : 'Эта версия не может проверить балку';
}
