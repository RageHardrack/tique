import { describe, expect, it } from 'vitest';

import type { SplitFormState } from '../entities/SharedExpense';
import {
  SplitCalculator,
  localizeSplitError,
  previewSplit,
} from './SplitCalculator';

function byUser(
  shares: Array<{ userId: string; amount: number }>,
): Record<string, number> {
  return Object.fromEntries(
    shares.map((share) => [share.userId, share.amount]),
  );
}

function sum(shares: Array<{ amount: number }>): number {
  return (
    Math.round(
      (shares.reduce((acc, share) => acc + share.amount, 0) + 1e-9) * 100,
    ) / 100
  );
}

describe('SplitCalculator (Tique preview parity copy)', () => {
  it('splits 100 EQUAL among 3 with the remainder on the payer when the payer participates', () => {
    const shares = SplitCalculator.calculate({
      method: 'EQUAL',
      total: 100,
      payerUserId: 'b',
      participants: [{ userId: 'a' }, { userId: 'b' }, { userId: 'c' }],
    });

    expect(byUser(shares)).toEqual({ a: 33.33, b: 33.34, c: 33.33 });
    expect(sum(shares)).toBe(100);
  });

  it('gives the remainder to the first participant by userId when the payer is absent', () => {
    const shares = SplitCalculator.calculate({
      method: 'EQUAL',
      total: 100,
      payerUserId: 'z-payer',
      participants: [{ userId: 'm' }, { userId: 'a' }, { userId: 'z' }],
    });

    expect(byUser(shares)).toEqual({ a: 33.34, m: 33.33, z: 33.33 });
    expect(sum(shares)).toBe(100);
  });

  it('subtracts a negative remainder from the payer and uses half-up rounding', () => {
    const shares = SplitCalculator.calculate({
      method: 'EQUAL',
      total: 0.05,
      payerUserId: 'b',
      participants: [{ userId: 'a' }, { userId: 'b' }, { userId: 'c' }],
    });

    expect(byUser(shares)).toEqual({ a: 0.02, b: 0.01, c: 0.02 });
    expect(sum(shares)).toBe(0.05);

    expect(
      byUser(
        SplitCalculator.calculate({
          method: 'FIXED',
          total: 4.975,
          payerUserId: 'a',
          participants: [{ userId: 'a', splitValue: 4.975 }],
        }),
      ),
    ).toEqual({ a: 4.98 });
  });

  it('computes PERCENT, FIXED and SHARES and rejects invalid totals with exact messages', () => {
    expect(
      byUser(
        SplitCalculator.calculate({
          method: 'PERCENT',
          total: 100,
          payerUserId: 'a',
          participants: [
            { userId: 'a', splitValue: 60 },
            { userId: 'b', splitValue: 40 },
          ],
        }),
      ),
    ).toEqual({ a: 60, b: 40 });

    expect(() =>
      SplitCalculator.calculate({
        method: 'PERCENT',
        total: 100,
        payerUserId: 'a',
        participants: [
          { userId: 'a', splitValue: 50 },
          { userId: 'b', splitValue: 49 },
        ],
      }),
    ).toThrow('PERCENT shares must sum to 100');

    expect(
      byUser(
        SplitCalculator.calculate({
          method: 'FIXED',
          total: 100,
          payerUserId: 'a',
          participants: [
            { userId: 'a', splitValue: 30 },
            { userId: 'b', splitValue: 70 },
          ],
        }),
      ),
    ).toEqual({ a: 30, b: 70 });

    expect(() =>
      SplitCalculator.calculate({
        method: 'FIXED',
        total: 100,
        payerUserId: 'a',
        participants: [
          { userId: 'a', splitValue: 30 },
          { userId: 'b', splitValue: 60 },
        ],
      }),
    ).toThrow('FIXED shares must sum to the bill total');

    expect(
      byUser(
        SplitCalculator.calculate({
          method: 'SHARES',
          total: 100,
          payerUserId: 'a',
          participants: [
            { userId: 'a', splitValue: 1 },
            { userId: 'b', splitValue: 3 },
          ],
        }),
      ),
    ).toEqual({ a: 25, b: 75 });

    expect(() =>
      SplitCalculator.calculate({
        method: 'SHARES',
        total: 100,
        payerUserId: 'a',
        participants: [
          { userId: 'a', splitValue: 1 },
          { userId: 'b', splitValue: 0 },
        ],
      }),
    ).toThrow('SHARES weights must be positive');
  });

  it('maps split errors to the local Spanish guards used by the split editor', () => {
    expect(localizeSplitError('PERCENT shares must sum to 100')).toBe(
      'La suma de porcentajes debe ser 100',
    );
    expect(localizeSplitError('FIXED shares must sum to the bill total')).toBe(
      'La suma de montos debe ser igual al total',
    );
  });

  it('previews only selected participants and reports validation messages', () => {
    const state: SplitFormState = {
      method: 'EQUAL',
      payerUserId: 'a',
      participants: [
        { userId: 'a', selected: true, splitValue: null },
        { userId: 'b', selected: true, splitValue: null },
        { userId: 'c', selected: false, splitValue: null },
      ],
    };

    const preview = previewSplit(state, 100);
    expect(preview.validationMessage).toBeNull();
    expect(byUser(preview.shares)).toEqual({ a: 50, b: 50 });

    const invalidPercent: SplitFormState = {
      method: 'PERCENT',
      payerUserId: 'a',
      participants: [
        { userId: 'a', selected: true, splitValue: 60 },
        { userId: 'b', selected: true, splitValue: 30 },
      ],
    };
    expect(previewSplit(invalidPercent, 100).validationMessage).toBe(
      'La suma de porcentajes debe ser 100',
    );

    const invalidFixed: SplitFormState = {
      method: 'FIXED',
      payerUserId: 'a',
      participants: [
        { userId: 'a', selected: true, splitValue: 60 },
        { userId: 'b', selected: true, splitValue: 30 },
      ],
    };
    expect(previewSplit(invalidFixed, 100).validationMessage).toBe(
      'La suma de montos debe ser igual al total',
    );
  });
});
