import { describe, expect, it } from 'vitest';

import { CurrencyConverter } from './CurrencyConverter';
import { SharedExpenseProjectionService } from './SharedExpenseProjectionService';
import type {
  SharedBill,
  SharedBillTemplate,
} from '../entities/SharedExpense';
import type { SupportedCurrency } from '../entities/Account';

function template(
  overrides: Partial<SharedBillTemplate> = {},
): SharedBillTemplate {
  return {
    id: 't-rent',
    householdId: 'h-1',
    createdById: 'u1',
    name: 'Alquiler',
    estimatedAmount: 900,
    currency: 'USD',
    frequency: 'MONTHLY',
    customIntervalDays: null,
    nextDueDate: '2026-01-15',
    isActive: true,
    splitMethod: 'EQUAL',
    payerUserId: 'u1',
    createdAt: '',
    updatedAt: '',
    participants: [
      { userId: 'u1', splitValue: null },
      { userId: 'u2', splitValue: null },
      { userId: 'u3', splitValue: null },
    ],
    ...overrides,
  };
}

function bill(overrides: Partial<SharedBill> = {}): SharedBill {
  return {
    id: 'b-1',
    householdId: 'h-1',
    templateId: 't-rent',
    createdById: 'u1',
    payerUserId: 'u1',
    name: 'Alquiler',
    amount: 900,
    currency: 'USD',
    splitMethod: 'EQUAL',
    periodKey: '2026-01',
    status: 'OPEN',
    createdAt: '',
    updatedAt: '',
    shares: [],
    settlements: [],
    ...overrides,
  };
}

const convertFn = (
  amount: number,
  from: string,
  to: SupportedCurrency,
): number => CurrencyConverter.convert(amount, from, to);

describe('SharedExpenseProjectionService (AC43, AC44)', () => {
  it('expands a MONTHLY template to one line and a WEEKLY template to 4 or 5 lines', () => {
    const monthly = SharedExpenseProjectionService.project({
      year: 2026,
      month: 1,
      timezone: 'UTC',
      baseCurrency: 'USD',
      convertFn,
      templates: [template()],
      bills: [],
      userId: 'u1',
    });
    expect(monthly.lines).toHaveLength(1);
    expect(monthly.lines[0].dayKey).toBe('2026-01-15');

    const weeklyFive = SharedExpenseProjectionService.project({
      year: 2026,
      month: 1,
      timezone: 'UTC',
      baseCurrency: 'USD',
      convertFn,
      templates: [
        template({
          id: 't-weekly-5',
          frequency: 'WEEKLY',
          nextDueDate: '2026-01-01',
        }),
      ],
      bills: [],
      userId: 'u1',
    });
    expect(weeklyFive.lines.map((line) => line.dayKey)).toEqual([
      '2026-01-01',
      '2026-01-08',
      '2026-01-15',
      '2026-01-22',
      '2026-01-29',
    ]);

    const weeklyFour = SharedExpenseProjectionService.project({
      year: 2026,
      month: 1,
      timezone: 'UTC',
      baseCurrency: 'USD',
      convertFn,
      templates: [
        template({
          id: 't-weekly-4',
          frequency: 'WEEKLY',
          nextDueDate: '2026-01-06',
        }),
      ],
      bills: [],
      userId: 'u1',
    });
    expect(weeklyFour.lines.map((line) => line.dayKey)).toEqual([
      '2026-01-06',
      '2026-01-13',
      '2026-01-20',
      '2026-01-27',
    ]);
  });

  it('expands an inactive template to zero lines', () => {
    const result = SharedExpenseProjectionService.project({
      year: 2026,
      month: 1,
      timezone: 'UTC',
      baseCurrency: 'USD',
      convertFn,
      templates: [template({ isActive: false })],
      bills: [],
      userId: 'u1',
    });
    expect(result.lines).toEqual([]);
    expect(result.estimatedTotalBase).toBe(0);
    expect(result.realTotalBase).toBe(0);
  });

  it('computes myShare = 300 for 900 USD split equally among 3 and converts it to base', () => {
    const result = SharedExpenseProjectionService.project({
      year: 2026,
      month: 1,
      timezone: 'UTC',
      baseCurrency: 'PEN',
      convertFn,
      templates: [template()],
      bills: [],
      userId: 'u1',
    });

    const line = result.lines[0];
    expect(line.label).toBe('Alquiler');
    expect(line.estimatedTotal).toBe(900);
    expect(line.myShare).toBe(300);
    expect(line.myShareBase).toBe(1125);
    expect(line.confirmed).toBe(false);
    expect(result.estimatedTotalBase).toBe(3375);
    expect(result.realTotalBase).toBe(3375);
  });

  it('yields myShare = 0 when the session user is not a participant', () => {
    const result = SharedExpenseProjectionService.project({
      year: 2026,
      month: 1,
      timezone: 'UTC',
      baseCurrency: 'USD',
      convertFn,
      templates: [template()],
      bills: [],
      userId: 'u9',
    });
    expect(result.lines[0].myShare).toBe(0);
  });

  it('marks a matching shared bill as confirmed and reports its real amount instead of the estimate', () => {
    const result = SharedExpenseProjectionService.project({
      year: 2026,
      month: 1,
      timezone: 'UTC',
      baseCurrency: 'PEN',
      convertFn,
      templates: [template()],
      bills: [bill({ amount: 1200 })],
      userId: 'u1',
    });

    expect(result.lines[0].confirmed).toBe(true);
    expect(result.lines[0].estimatedTotal).toBe(900);
    expect(result.estimatedTotalBase).toBe(3375);
    expect(result.realTotalBase).toBe(4500);
  });

  it('ignores a VOID bill for confirmation and sums estimates across templates', () => {
    const result = SharedExpenseProjectionService.project({
      year: 2026,
      month: 1,
      timezone: 'UTC',
      baseCurrency: 'USD',
      convertFn,
      templates: [
        template(),
        template({
          id: 't-internet',
          name: 'Internet',
          estimatedAmount: 90,
          nextDueDate: '2026-01-20',
        }),
      ],
      bills: [bill({ status: 'VOID', amount: 1200 })],
      userId: 'u1',
    });

    expect(result.lines.every((line) => line.confirmed === false)).toBe(true);
    expect(result.estimatedTotalBase).toBe(990);
    expect(result.realTotalBase).toBe(990);
  });
});
