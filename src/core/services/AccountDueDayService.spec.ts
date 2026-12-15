import { describe, expect, it } from 'vitest';

import { AccountDueDayService } from './AccountDueDayService';

describe('AccountDueDayService', () => {
  it('keeps a stored due day as-is', () => {
    expect(AccountDueDayService.parse(5)).toBe(5);
    expect(AccountDueDayService.parse(10)).toBe(10);
    expect(AccountDueDayService.parse(31)).toBe(31);
    expect(AccountDueDayService.parse('10')).toBe(10);
  });

  it('returns null when the day is missing or out of range, never guessing day 5', () => {
    expect(AccountDueDayService.parse(null)).toBeNull();
    expect(AccountDueDayService.parse(undefined)).toBeNull();
    expect(AccountDueDayService.parse('')).toBeNull();
    expect(AccountDueDayService.parse(0)).toBeNull();
    expect(AccountDueDayService.parse(32)).toBeNull();
    expect(AccountDueDayService.parse(3.5)).toBeNull();
    expect(AccountDueDayService.parse('abc')).toBeNull();
  });

  it('accepts only integers from 1 to 31 as a typed day', () => {
    expect(AccountDueDayService.isValid(1)).toBe(true);
    expect(AccountDueDayService.isValid(31)).toBe(true);
    expect(AccountDueDayService.isValid(0)).toBe(false);
    expect(AccountDueDayService.isValid(32)).toBe(false);
    expect(AccountDueDayService.isValid(4.2)).toBe(false);
    expect(AccountDueDayService.isValid(null)).toBe(false);
    expect(AccountDueDayService.isValid('')).toBe(false);
  });

  it('describes the stored day in Spanish and never invents a day', () => {
    expect(AccountDueDayService.describe(10)).toBe('Día 10');
    expect(AccountDueDayService.describe(null)).toBe(
      'Día de pago no configurado',
    );
    expect(AccountDueDayService.describe(undefined)).toBe(
      'Día de pago no configurado',
    );
    expect(AccountDueDayService.describe(0)).toBe('Día de pago no configurado');
    expect(AccountDueDayService.describe(32)).toBe(
      'Día de pago no configurado',
    );
  });
});
