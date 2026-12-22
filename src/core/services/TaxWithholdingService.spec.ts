import { describe, expect, it, vi } from 'vitest';

import { TaxWithholdingService } from './TaxWithholdingService';

const convertToPen = (amount: number, from: string) =>
  from.toUpperCase() === 'PEN' ? amount : amount * 3.75;

describe('TaxWithholdingService (criterion 41)', () => {
  it('keeps the PEN behavior with a strict 1500 threshold', () => {
    expect(
      TaxWithholdingService.suggestForReceipt({
        amount: 1000,
        currency: 'PEN',
        convertToPen,
      }),
    ).toBe(0);
    expect(
      TaxWithholdingService.suggestForReceipt({
        amount: 1500,
        currency: 'PEN',
        convertToPen,
      }),
    ).toBe(0);
    expect(
      TaxWithholdingService.suggestForReceipt({
        amount: 1500.01,
        currency: 'PEN',
        convertToPen,
      }),
    ).toBe(120);
    expect(
      TaxWithholdingService.suggestForReceipt({
        amount: 2000,
        currency: 'PEN',
        convertToPen,
      }),
    ).toBe(160);
  });

  it('converts a non-PEN receipt to PEN before applying the threshold', () => {
    const spy = vi.fn(convertToPen);

    // 400 USD * 3.75 = 1500 PEN, strict boundary -> 0.
    expect(
      TaxWithholdingService.suggestForReceipt({
        amount: 400,
        currency: 'USD',
        convertToPen: spy,
      }),
    ).toBe(0);
    expect(spy).toHaveBeenCalledWith(400, 'USD');

    // 500 USD * 3.75 = 1875 PEN -> round2(1875 * 0.08) = 150.
    expect(
      TaxWithholdingService.suggestForReceipt({
        amount: 500,
        currency: 'USD',
        convertToPen,
      }),
    ).toBe(150);

    // 1000 USD * 3.75 = 3750 PEN -> 300.
    expect(
      TaxWithholdingService.suggestForReceipt({
        amount: 1000,
        currency: 'USD',
        convertToPen,
      }),
    ).toBe(300);
  });

  it('formats the regime labels', () => {
    expect(TaxWithholdingService.formatRegimeLabel('NONE')).toBe('Sin régimen');
    expect(
      TaxWithholdingService.formatRegimeLabel('FOURTH_CATEGORY_INCOME'),
    ).toBe('4ta categoría');
    expect(
      TaxWithholdingService.formatRegimeLabel('FIFTH_CATEGORY_INCOME'),
    ).toBe('5ta categoría');
  });
});
