/**
 * Школы КазГАСА для выбора при входе (решение автора 2026-12-16: только школы, без групп).
 *
 * Как править:
 *  - name — название, которое видно на экране. Его можно менять как угодно.
 *  - id — постоянный код латиницей. По нему выбор хранится на телефоне — не менять.
 *  - groups — названия групп школы, только подпись-пояснение на экране выбора.
 *  - normCodes — какие коды специальностей из norms-catalog.json у школы «свои» в «Нормах»
 *    (документы с кодом all видны всем).
 *  - legacyGroupIds — коды групп из прежней версии (до 2026-12-16): по ним профиль
 *    уже зарегистрированных сам переходит на школу. Не удалять.
 *
 * Проверяет тест src/profile/schools.test.ts.
 */

export type SchoolId = 'construction' | 'engineering' | 'arch-design' | 'other';

export interface SchoolData {
  id: SchoolId;
  name: string;
  groups: string[];
  normCodes: string[];
  legacyGroupIds: string[];
}

export const SCHOOLS: SchoolData[] = [
  {
    id: 'construction',
    name: 'Школа строительства',
    groups: ['РПЗС', 'ТПГС', 'ТГВ', 'САДиА', 'ВИПУ', 'ИТС'],
    normCodes: ['rpzs', 'tpgs', 'tgv'],
    legacyGroupIds: ['rpzs', 'tpgs', 'tgv', 'sadia', 'vipu', 'its'],
  },
  {
    id: 'engineering',
    name: 'Школа инженерии',
    groups: ['Кад', 'ГиК', 'ИДМП', 'РЭиТ', 'ИСМук', 'ЭМС', 'ПСМИК'],
    // Геодезия — Школе инженерии (решение автора 2026-12-16).
    normCodes: ['geo'],
    legacyGroupIds: ['kad', 'gik', 'idmp', 'reit', 'ismuk', 'ems', 'psmik'],
  },
  {
    id: 'arch-design',
    name: 'Школа архитектуры и дизайна',
    groups: ['АЖиОЗ', 'ГД', 'АД', 'ДМ'],
    normCodes: ['arch', 'design'],
    legacyGroupIds: ['azhioz', 'gd', 'ad', 'dm'],
  },
];

/** Пункт «Другое» — без школы: свои — все инструменты. */
export const OTHER_SCHOOL: SchoolData = {
  id: 'other',
  name: 'Другое',
  groups: [],
  normCodes: [],
  legacyGroupIds: ['other'],
};
