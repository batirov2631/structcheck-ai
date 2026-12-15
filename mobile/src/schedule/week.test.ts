import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  formatDate,
  isIsoDate,
  mondayOf,
  weekdayIndex,
} from './dates';
import { formatWeekRange, weekInfo, weekNumber, weekParity } from './week';

const START = '2026-08-31'; // понедельник, начало семестра по умолчанию

describe('даты', () => {
  it('31.08.2026 — понедельник, 16.11.2026 — понедельник, 22.11.2026 — воскресенье', () => {
    expect(weekdayIndex('2026-08-31')).toBe(0);
    expect(weekdayIndex('2026-11-16')).toBe(0);
    expect(weekdayIndex('2026-11-22')).toBe(6);
  });

  it('понедельник недели', () => {
    expect(mondayOf('2026-11-19')).toBe('2026-11-16'); // четверг → пн
    expect(mondayOf('2026-11-22')).toBe('2026-11-16'); // воскресенье → пн той же недели
    expect(mondayOf('2026-11-16')).toBe('2026-11-16');
  });

  it('сложение дней через границу месяца и года', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); // високосный год
    expect(daysBetween('2026-08-31', '2026-11-16')).toBe(77);
  });

  it('формат даты', () => {
    expect(formatDate('2026-11-16')).toBe('16.11.2026');
  });

  it('проверка формата даты', () => {
    expect(isIsoDate('2026-08-31')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('31.08.2026')).toBe(false);
    expect(isIsoDate(20260831)).toBe(false);
  });
});

describe('номер недели от начала семестра 31.08.2026', () => {
  it('16–22 ноября 2026 — неделя № 12, как на портале', () => {
    /*
     * От 31.08 до 16.11: 1 (31.08) + 30 (сентябрь) + 31 (октябрь) + 15 (1–15.11) = 77 дней
     * 77 / 7 = 11 полных недель → 16.11 начинает неделю № 12.
     */
    expect(weekNumber(START, '2026-11-16')).toBe(12);
    expect(weekNumber(START, '2026-11-19')).toBe(12);
    expect(weekNumber(START, '2026-11-22')).toBe(12);
  });

  it('заголовок плашки', () => {
    expect(weekInfo(START, '2026-11-18', false).title).toBe(
      'Неделя № 12 (16.11.2026 — 22.11.2026)',
    );
  });

  it('первая неделя — с 31.08 по 06.09, следующая начинается 07.09', () => {
    expect(weekNumber(START, '2026-08-31')).toBe(1);
    expect(weekNumber(START, '2026-09-06')).toBe(1);
    expect(weekNumber(START, '2026-09-07')).toBe(2);
  });

  it('понедельник 23.11 — уже неделя № 13', () => {
    expect(weekNumber(START, '2026-11-23')).toBe(13);
  });

  it('через Новый год: 04.01.2027 — неделя № 19', () => {
    // 31.08 → 31.12 = 122 дня, ещё 4 дня до 04.01 → 126 = 18 недель
    expect(weekNumber(START, '2027-01-04')).toBe(19);
  });

  it('если семестр начинается в среду, неделя № 1 всё равно с понедельника', () => {
    expect(weekNumber('2026-09-02', '2026-08-31')).toBe(1);
    expect(weekNumber('2026-09-02', '2026-11-16')).toBe(12);
  });

  it('до начала семестра — номер 0 и особый заголовок', () => {
    expect(weekNumber(START, '2026-08-30')).toBe(0);
    expect(weekInfo(START, '2026-08-25', false).title).toBe(
      'До начала семестра (24.08.2026 — 30.08.2026)',
    );
  });
});

describe('подписи плашки недели', () => {
  it('крупно «Неделя 12» без слов про чётность, мелко «16–22 ноября»; чётность — только в parity', () => {
    const w = weekInfo(START, '2026-11-18', false);
    expect(w.headline).toBe('Неделя 12');
    expect(w.parity).toBe('even');
    expect(w.rangeLabel).toBe('16–22 ноября');
  });

  it('неделя на стыке месяцев и лет', () => {
    expect(formatWeekRange('2026-11-30', '2026-12-06')).toBe('30 ноября – 6 декабря');
    expect(formatWeekRange('2026-12-28', '2027-01-03')).toBe('28 декабря – 3 января');
  });

  it('до начала семестра — без номера и чётности', () => {
    expect(weekInfo(START, '2026-08-25', false).headline).toBe('До начала семестра');
  });

  it('с поменянной чётностью: подпись та же, чётность другая', () => {
    const w = weekInfo(START, '2026-11-18', true);
    expect(w.headline).toBe('Неделя 12');
    expect(w.parity).toBe('odd');
  });
});

describe('чётность недели', () => {
  it('неделя № 12 — чётная, № 13 — нечётная', () => {
    expect(weekParity(12, false)).toBe('even');
    expect(weekParity(13, false)).toBe('odd');
    expect(weekInfo(START, '2026-11-16', false).parity).toBe('even');
  });

  it('«Поменять чётность» меняет их местами', () => {
    expect(weekParity(12, true)).toBe('odd');
    expect(weekParity(13, true)).toBe('even');
    expect(weekInfo(START, '2026-11-16', true).parity).toBe('odd');
  });
});
