import { describe, expect, it } from 'vitest';

import type { Loan } from '../entities/Loan';
import type { Account } from '../entities/Account';
import type { Subscription } from '../entities/Subscription';
import { FinancialCalendarService } from './FinancialCalendarService';

describe('FinancialCalendarService', () => {
  const dummySubscriptions: Subscription[] = [
    {
      id: 'sub-1',
      userId: 'u1',
      name: 'Netflix 4K',
      accountId: 'acc-1',
      amount: 15.99,
      currency: 'USD',
      frequency: 'MONTHLY',
      nextDueDate: '2026-09-15T00:00:00.000Z',
      isActive: true,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const dummyLoans: Loan[] = [
    {
      id: 'loan-1',
      userId: 'u1',
      personName: 'Cashea Cuota 1',
      type: 'BORROWED',
      amount: 45.0,
      remainingAmount: 45.0,
      currency: 'USD',
      dueDate: '2026-09-20T00:00:00.000Z',
      status: 'PENDING',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const dummyAccounts: Account[] = [
    {
      id: 'acc-cc',
      userId: 'u1',
      name: 'Banesco Master Gold',
      type: 'CREDIT_CARD',
      balance: 120.0,
      creditLimit: 1000.0,
      statementClosingDay: 10,
      paymentDueDay: 25,
      currency: 'USD',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  it('generates month data with subscriptions, loans, and credit card dates', () => {
    const data = FinancialCalendarService.generateMonthData({
      year: 2026,
      month: 9, // Septiembre
      subscriptions: dummySubscriptions,
      loans: dummyLoans,
      accounts: dummyAccounts,
      today: new Date(2026, 8, 1),
    });

    expect(data.year).toBe(2026);
    expect(data.month).toBe(9);
    expect(data.monthName).toBe('Septiembre');
    expect(data.days.length).toBe(30);

    // Day 10: Credit card cutoff
    const day10 = data.days.find((d) => d.dayNumber === 10);
    expect(day10?.events.some((e) => e.type === 'CREDIT_CARD_CUTOFF')).toBe(
      true,
    );

    // Day 15: Netflix subscription
    const day15 = data.days.find((d) => d.dayNumber === 15);
    expect(day15?.events.some((e) => e.title === 'Netflix 4K')).toBe(true);
    expect(day15?.totalAmountDue).toBe(15.99);

    // Day 20: Cashea Loan payment
    const day20 = data.days.find((d) => d.dayNumber === 20);
    expect(day20?.events.some((e) => e.type === 'LOAN_PAYMENT')).toBe(true);

    // Day 25: Credit card payment
    const day25 = data.days.find((d) => d.dayNumber === 25);
    expect(day25?.events.some((e) => e.type === 'CREDIT_CARD_PAYMENT')).toBe(
      true,
    );

    expect(data.totalProjectedExpenses).toBe(15.99 + 45.0 + 120.0);
  });

  it('converts multi-currency events to target base currency when convertFn is provided', () => {
    const multiSub: Subscription[] = [
      {
        id: 'sub-usd-1',
        userId: 'u1',
        name: 'CleanMyMac',
        accountId: 'acc-1',
        amount: 53.4,
        currency: 'USD',
        frequency: 'YEARLY',
        nextDueDate: '2026-09-24T00:00:00.000Z',
        isActive: true,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: 'sub-usd-2',
        userId: 'u1',
        name: 'AlDente Pro',
        accountId: 'acc-1',
        amount: 11.99,
        currency: 'USD',
        frequency: 'YEARLY',
        nextDueDate: '2026-09-24T00:00:00.000Z',
        isActive: true,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ];

    // Rate: 1 USD = 3.356 PEN
    const mockConvert = (amt: number, from: string, to: string) => {
      if (from === 'USD' && to === 'PEN') return amt * 3.356;
      return amt;
    };

    const data = FinancialCalendarService.generateMonthData({
      year: 2026,
      month: 9,
      subscriptions: multiSub,
      targetCurrency: 'PEN',
      convertFn: mockConvert,
    });

    const day24 = data.days.find((d) => d.dayNumber === 24);
    // (53.40 + 11.99) * 3.356 = 65.39 * 3.356 = 219.44884 -> 219.45
    expect(day24?.totalAmountDue).toBe(219.45);
    expect(data.totalProjectedExpenses).toBe(219.45);
  });

  describe("today in the user's time zone (S1)", () => {
    // 23:30 on October 31 in Lima, 00:30 on November 1 in Caracas and in UTC.
    const BOUNDARY_INSTANT = new Date('2026-11-01T04:30:00.000Z');

    function subscriptionDueOn(
      id: string,
      name: string,
      day: string,
    ): Subscription {
      return {
        id,
        userId: 'u1',
        name,
        accountId: 'acc-1',
        amount: 10,
        currency: 'USD',
        frequency: 'MONTHLY',
        nextDueDate: `${day}T12:00:00.000Z`,
        isActive: true,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      };
    }

    function octoberFor(timezone: string | null) {
      return FinancialCalendarService.generateMonthData({
        year: 2026,
        month: 10,
        subscriptions: [
          subscriptionDueOn('sub-31', 'Alquiler', '2026-10-31'),
          subscriptionDueOn('sub-30', 'Internet', '2026-10-30'),
        ],
        today: BOUNDARY_INSTANT,
        timezone,
      });
    }

    it('keeps October 31 as today for a Lima user, where November has not started', () => {
      const data = octoberFor('America/Lima');

      expect(
        data.days.filter((day) => day.isToday).map((day) => day.date),
      ).toEqual(['2026-10-31']);
      expect(
        data.days.find((day) => day.date === '2026-10-31')?.events[0].status,
      ).toBe('PENDING');
      expect(
        data.days.find((day) => day.date === '2026-10-30')?.events[0].status,
      ).toBe('OVERDUE');
    });

    it('moves today to November 1 for a Caracas user and for a user without a zone', () => {
      for (const timezone of ['America/Caracas', null]) {
        const november = FinancialCalendarService.generateMonthData({
          year: 2026,
          month: 11,
          today: BOUNDARY_INSTANT,
          timezone,
        });

        expect(
          november.days.filter((day) => day.isToday).map((day) => day.date),
        ).toEqual(['2026-11-01']);

        const october = octoberFor(timezone);
        expect(october.days.some((day) => day.isToday)).toBe(false);
        expect(
          october.days.find((day) => day.date === '2026-10-31')?.events[0]
            .status,
        ).toBe('OVERDUE');
      }
    });
  });
});
