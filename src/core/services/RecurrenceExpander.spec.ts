import { describe, expect, it } from 'vitest';

import {
  RecurrenceExpander,
  type RecurrenceSource,
} from './RecurrenceExpander';

function source(overrides: Partial<RecurrenceSource> = {}): RecurrenceSource {
  return {
    nextDueDate: '2026-01-05',
    frequency: 'MONTHLY',
    customIntervalDays: null,
    isActive: true,
    ...overrides,
  };
}

describe('RecurrenceExpander (criterion 11)', () => {
  it('expands an inactive row to no days', () => {
    expect(
      RecurrenceExpander.expandInMonth(
        source({ frequency: 'WEEKLY', isActive: false }),
        2026,
        1,
      ),
    ).toEqual([]);
  });

  it('returns 4 or 5 days for a WEEKLY row', () => {
    const weekly = source({ frequency: 'WEEKLY', nextDueDate: '2026-01-05' });

    expect(RecurrenceExpander.expandInMonth(weekly, 2026, 1)).toEqual([
      '2026-01-05',
      '2026-01-12',
      '2026-01-19',
      '2026-01-26',
    ]);
    expect(RecurrenceExpander.expandInMonth(weekly, 2026, 2)).toEqual([
      '2026-02-02',
      '2026-02-09',
      '2026-02-16',
      '2026-02-23',
    ]);

    const fiveDayMonth = source({
      frequency: 'WEEKLY',
      nextDueDate: '2026-01-01',
    });
    expect(RecurrenceExpander.expandInMonth(fiveDayMonth, 2026, 1)).toEqual([
      '2026-01-01',
      '2026-01-08',
      '2026-01-15',
      '2026-01-22',
      '2026-01-29',
    ]);
  });

  it('returns one day for a MONTHLY row in every month it lands on', () => {
    const monthly = source({ frequency: 'MONTHLY', nextDueDate: '2026-01-15' });

    expect(RecurrenceExpander.expandInMonth(monthly, 2026, 1)).toEqual([
      '2026-01-15',
    ]);
    expect(RecurrenceExpander.expandInMonth(monthly, 2026, 4)).toEqual([
      '2026-04-15',
    ]);
  });

  it('returns one day only in its due month for a YEARLY row', () => {
    const yearly = source({ frequency: 'YEARLY', nextDueDate: '2026-03-10' });

    expect(RecurrenceExpander.expandInMonth(yearly, 2026, 3)).toEqual([
      '2026-03-10',
    ]);
    expect(RecurrenceExpander.expandInMonth(yearly, 2026, 4)).toEqual([]);
    expect(RecurrenceExpander.expandInMonth(yearly, 2027, 3)).toEqual([
      '2027-03-10',
    ]);
  });

  it('lands BIMONTHLY, QUARTERLY and SEMIANNUAL rows only on their months', () => {
    const bimonthly = source({
      frequency: 'BIMONTHLY',
      nextDueDate: '2026-01-20',
    });
    expect(RecurrenceExpander.expandInMonth(bimonthly, 2026, 2)).toEqual([]);
    expect(RecurrenceExpander.expandInMonth(bimonthly, 2026, 3)).toEqual([
      '2026-03-20',
    ]);

    const quarterly = source({
      frequency: 'QUARTERLY',
      nextDueDate: '2026-01-20',
    });
    expect(RecurrenceExpander.expandInMonth(quarterly, 2026, 2)).toEqual([]);
    expect(RecurrenceExpander.expandInMonth(quarterly, 2026, 4)).toEqual([
      '2026-04-20',
    ]);

    const semiannual = source({
      frequency: 'SEMIANNUAL',
      nextDueDate: '2026-01-20',
    });
    expect(RecurrenceExpander.expandInMonth(semiannual, 2026, 3)).toEqual([]);
    expect(RecurrenceExpander.expandInMonth(semiannual, 2026, 7)).toEqual([
      '2026-07-20',
    ]);
  });

  it('steps 30 days for CUSTOM without a positive interval', () => {
    const custom = source({
      frequency: 'CUSTOM',
      customIntervalDays: null,
      nextDueDate: '2026-01-01',
    });
    expect(RecurrenceExpander.expandInMonth(custom, 2026, 1)).toEqual([
      '2026-01-01',
      '2026-01-31',
    ]);

    const customShort = source({
      frequency: 'CUSTOM',
      customIntervalDays: 10,
      nextDueDate: '2026-01-01',
    });
    expect(RecurrenceExpander.expandInMonth(customShort, 2026, 1)).toEqual([
      '2026-01-01',
      '2026-01-11',
      '2026-01-21',
      '2026-01-31',
    ]);
  });

  it('returns no days when the next due date is after the selected month', () => {
    const future = source({
      frequency: 'MONTHLY',
      nextDueDate: '2026-05-10',
    });
    expect(RecurrenceExpander.expandInMonth(future, 2026, 4)).toEqual([]);
    expect(RecurrenceExpander.expandInMonth(future, 2026, 5)).toEqual([
      '2026-05-10',
    ]);
  });

  it('mirrors Guilliman month-end overflow on day 29-31 rows', () => {
    const monthEnd = source({
      frequency: 'MONTHLY',
      nextDueDate: '2026-01-31',
    });
    // January 31 + 1 month overflows to March 3 in a non-leap year, the same
    // exit Guilliman's advanceDueDate stores, so February has no occurrence.
    expect(RecurrenceExpander.expandInMonth(monthEnd, 2026, 2)).toEqual([]);
    expect(RecurrenceExpander.expandInMonth(monthEnd, 2026, 3)).toEqual([
      '2026-03-03',
    ]);
  });

  it('reads the start day in the session user zone', () => {
    const stamped = source({
      frequency: 'MONTHLY',
      nextDueDate: '2026-12-01T02:00:00.000Z',
    });
    expect(RecurrenceExpander.expandInMonth(stamped, 2026, 12, 'UTC')).toEqual([
      '2026-12-01',
    ]);
    expect(
      RecurrenceExpander.expandInMonth(stamped, 2026, 12, 'America/Lima'),
    ).toEqual(['2026-12-30']);
  });

  it('advances a calendar day key with the same rule as Guilliman', () => {
    expect(RecurrenceExpander.advanceDayKey('2026-01-05', 'WEEKLY')).toBe(
      '2026-01-12',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-05', 'BIWEEKLY')).toBe(
      '2026-01-19',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-31', 'MONTHLY')).toBe(
      '2026-03-03',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-31', 'BIMONTHLY')).toBe(
      '2026-03-31',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-31', 'QUARTERLY')).toBe(
      '2026-05-01',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-15', 'SEMIANNUAL')).toBe(
      '2026-07-15',
    );
    expect(RecurrenceExpander.advanceDayKey('2024-02-29', 'YEARLY')).toBe(
      '2025-03-01',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-01', 'CUSTOM', 10)).toBe(
      '2026-01-11',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-01', 'CUSTOM', null)).toBe(
      '2026-01-31',
    );
  });

  it('pins advanceDayKey parity with Guilliman for overflow and custom intervals', () => {
    expect(RecurrenceExpander.advanceDayKey('2026-01-31', 'MONTHLY')).toBe(
      '2026-03-03',
    );
    expect(RecurrenceExpander.advanceDayKey('2024-02-29', 'YEARLY')).toBe(
      '2025-03-01',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-12-31', 'BIMONTHLY')).toBe(
      '2027-03-03',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-02-20', 'CUSTOM', 10)).toBe(
      '2026-03-02',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-05', 'CUSTOM', 0)).toBe(
      '2026-02-04',
    );
    expect(RecurrenceExpander.advanceDayKey('2026-01-05', 'CUSTOM', null)).toBe(
      '2026-02-04',
    );
  });
});
