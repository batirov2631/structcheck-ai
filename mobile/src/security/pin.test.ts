import { describe, expect, it } from 'vitest';
import { confirmPin, isValidPin } from './pin';

describe('формат PIN-кода', () => {
  it.each(['0000', '1234', '9876'])('%s — подходит', (pin) => {
    expect(isValidPin(pin)).toBe(true);
  });

  it.each([
    ['пусто', ''],
    ['3 цифры', '123'],
    ['5 цифр', '12345'],
    ['буквы', '12a4'],
    ['пробел', '12 4'],
    ['минус', '-123'],
  ])('%s — не подходит', (_name, pin) => {
    expect(isValidPin(pin)).toBe(false);
  });
});

describe('подтверждение PIN-кода при установке', () => {
  it('два одинаковых ввода → код принят', () => {
    expect(confirmPin('2580', '2580')).toEqual({ ok: true, pin: '2580' });
  });

  it('вводы не совпали → ошибка «не совпадают»', () => {
    expect(confirmPin('2580', '2581')).toEqual({ ok: false, reason: 'mismatch' });
  });

  it('неправильный формат → ошибка формата', () => {
    expect(confirmPin('258', '258')).toEqual({ ok: false, reason: 'invalid' });
  });
});
