import { describe, expect, it } from 'vitest';

import { SunatProfilePolicy } from './SunatProfilePolicy';

describe('SunatProfilePolicy — SUNAT profile activation rule (S7)', () => {
  it('is active only when enabled in Peru', () => {
    expect(
      SunatProfilePolicy.isActive({
        taxProfileEnabled: true,
        taxCountry: 'PE',
      }),
    ).toBe(true);
  });

  it('is inactive when disabled, even in Peru', () => {
    expect(
      SunatProfilePolicy.isActive({
        taxProfileEnabled: false,
        taxCountry: 'PE',
      }),
    ).toBe(false);
  });

  it('is inactive when enabled outside Peru', () => {
    expect(
      SunatProfilePolicy.isActive({
        taxProfileEnabled: true,
        taxCountry: 'VE',
      }),
    ).toBe(false);
  });

  it('is inactive for missing profiles or missing fields', () => {
    expect(SunatProfilePolicy.isActive(null)).toBe(false);
    expect(SunatProfilePolicy.isActive(undefined)).toBe(false);
    expect(SunatProfilePolicy.isActive({})).toBe(false);
    expect(SunatProfilePolicy.isActive({ taxCountry: 'PE' })).toBe(false);
    expect(SunatProfilePolicy.isActive({ taxProfileEnabled: true })).toBe(
      false,
    );
    expect(
      SunatProfilePolicy.isActive({
        taxProfileEnabled: true,
        taxCountry: 'pe',
      }),
    ).toBe(false);
  });
});
