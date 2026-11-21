/**
 * Школы и группы КазГАСА для выбора при входе.
 *
 * Как править:
 *  - name — название, которое видно на экране. Его можно менять как угодно.
 *  - id — постоянный код латиницей. По нему выбор хранится на телефоне,
 *    поэтому у существующей группы id лучше не менять (иначе пользователя
 *    один раз попросят выбрать группу заново). Коды не должны повторяться.
 *  - Новая группа — одна строка вида  { id: 'kod', name: 'Название' },
 *  - normCodes — какие коды специальностей из norms-catalog.json показывать
 *    в «Нормах» (документы с кодом all видны всем). У школы — для всех её групп.
 *
 * Проверяет тест src/profile/groups.test.ts.
 */

export interface GroupData {
  id: string;
  name: string;
  normCodes?: string[];
}

export interface SchoolData {
  id: string;
  name: string;
  normCodes?: string[];
  groups: GroupData[];
}

export const SCHOOLS: SchoolData[] = [
  {
    id: 'construction',
    name: 'Школа строительства',
    groups: [
      { id: 'rpzs', name: 'РПЗС', normCodes: ['rpzs'] },
      { id: 'tpgs', name: 'ТПГС', normCodes: ['tpgs'] },
      { id: 'tgv', name: 'ТГВ', normCodes: ['tgv'] },
      { id: 'sadia', name: 'САДиА' },
      { id: 'vipu', name: 'ВИПУ' },
      { id: 'its', name: 'ИТС' },
    ],
  },
  {
    id: 'engineering',
    name: 'Школа инженерии',
    groups: [
      { id: 'kad', name: 'Кад' },
      { id: 'gik', name: 'Гик' },
      { id: 'idmp', name: 'ИДМП' },
      { id: 'reit', name: 'РЭиТ' },
      { id: 'ismuk', name: 'ИСМук' },
      { id: 'ems', name: 'ЭМС' },
      { id: 'psmik', name: 'ПСМИК' },
    ],
  },
  {
    id: 'arch-design',
    name: 'Школа архитектуры и дизайна',
    normCodes: ['arch', 'design'],
    groups: [
      { id: 'azhioz', name: 'АЖиОЗ' },
      { id: 'gd', name: 'ГД' },
      { id: 'ad', name: 'АД' },
      { id: 'dm', name: 'ДМ' },
    ],
  },
];

/** Пункт «Другое» — без школы. */
export const OTHER_GROUP: GroupData = { id: 'other', name: 'Другое' };

// Код geo (Геодезия) из norms-catalog.json пока не привязан ни к одной группе —
// ждём ответа автора (см. CLAUDE.md, открытые вопросы).
