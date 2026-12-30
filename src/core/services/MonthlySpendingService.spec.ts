import { describe, expect, it, vi } from 'vitest';

import type { Transaction } from '../entities/Transaction';
import type { SupportedCurrency } from '../entities/Account';
import { MonthlySpendingService } from './MonthlySpendingService';

const createTransaction = (overrides: Partial<Transaction>): Transaction => ({
  id: 'tx-1',
  userId: 'user-1',
  accountId: 'account-1',
  categoryId: 'category-1',
  amount: 100,
  type: 'EXPENSE',
  date: '2025-05-15T12:00:00.000Z',
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

const convertFn = (
  amount: number,
  _fromCurrency: string,
  _toCurrency: SupportedCurrency,
): number => amount * 2;

describe('MonthlySpendingService', () => {
  it('filters transactions by the UTC year and month and excludes invalid dates', () => {
    const transactions = [
      createTransaction({ id: 'utc-match', date: '2025-05-31T23:59:59-04:00' }),
      createTransaction({
        id: 'prior-month',
        date: '2025-04-30T23:59:59.000Z',
      }),
      createTransaction({ id: 'invalid-date', date: 'not-a-date' }),
      createTransaction({ id: 'missing-date', date: '' }),
    ];

    expect(
      MonthlySpendingService.filterByMonth(transactions, 2025, 6, 'UTC'),
    ).toEqual([transactions[0]]);
    expect(
      MonthlySpendingService.filterByMonth(transactions, 2025, 4, null),
    ).toEqual([transactions[1]]);
  });

  describe('month membership in the session user zone (S1)', () => {
    // 2026-11-01T04:30Z is October 31 at 23:30 in Lima and November 1 at
    // 00:30 in Caracas: the instant both users must disagree about.
    const boundary = createTransaction({
      id: 'boundary',
      date: '2026-11-01T04:30:00.000Z',
    });
    const limaNovemberStart = createTransaction({
      id: 'lima-november-start',
      date: '2026-11-01T05:00:00.000Z',
    });
    const caracasOctoberEnd = createTransaction({
      id: 'caracas-october-end',
      date: '2026-11-01T03:59:59.999Z',
    });
    const transactions = [boundary, limaNovemberStart, caracasOctoberEnd];

    it('keeps the boundary instant in October for a Lima user', () => {
      expect(
        MonthlySpendingService.filterByMonth(
          transactions,
          2026,
          10,
          'America/Lima',
        ),
      ).toEqual([boundary, caracasOctoberEnd]);
      expect(
        MonthlySpendingService.filterByMonth(
          transactions,
          2026,
          11,
          'America/Lima',
        ),
      ).toEqual([limaNovemberStart]);
    });

    it('moves the boundary instant to November for a Caracas user', () => {
      expect(
        MonthlySpendingService.filterByMonth(
          transactions,
          2026,
          11,
          'America/Caracas',
        ),
      ).toEqual([boundary, limaNovemberStart]);
      expect(
        MonthlySpendingService.filterByMonth(
          transactions,
          2026,
          10,
          'America/Caracas',
        ),
      ).toEqual([caracasOctoberEnd]);
    });

    it('keeps UTC months for a user without a zone', () => {
      // All three instants are already November 1 in UTC.
      expect(
        MonthlySpendingService.filterByMonth(transactions, 2026, 10, null),
      ).toEqual([]);
      expect(
        MonthlySpendingService.filterByMonth(transactions, 2026, 11, undefined),
      ).toEqual([boundary, limaNovemberStart, caracasOctoberEnd]);
    });

    it('keeps a date-only row stored at 12:00Z on its day in Lima, Caracas and UTC', () => {
      const rows = [
        createTransaction({ id: 'october', date: '2026-10-15T12:00:00.000Z' }),
        createTransaction({ id: 'november', date: '2026-11-01T12:00:00.000Z' }),
      ];

      for (const zone of ['America/Lima', 'America/Caracas', 'UTC'] as const) {
        expect(
          MonthlySpendingService.filterByMonth(rows, 2026, 10, zone),
        ).toEqual([rows[0]]);
        expect(
          MonthlySpendingService.filterByMonth(rows, 2026, 11, zone),
        ).toEqual([rows[1]]);
      }
    });
  });

  it('sums only categorized expenses from the requested month in the base currency', () => {
    const transactions = [
      createTransaction({ id: 'current', amount: 120, exchangeRate: 4 }),
      createTransaction({ id: 'previous', date: '2025-04-15T12:00:00.000Z' }),
      createTransaction({ id: 'income', type: 'INCOME' }),
      createTransaction({ id: 'uncategorized', categoryId: null }),
      createTransaction({ id: 'missing-category', categoryId: undefined }),
    ];

    const fallbackConvert = vi.fn(convertFn);
    const spent = MonthlySpendingService.sumExpensesByCategory({
      transactions,
      year: 2025,
      month: 5,
      timezone: 'UTC',
      baseCurrency: 'USD',
      accountsCurrencyMap: { 'account-1': 'VES' },
      convertFn: fallbackConvert,
    });

    expect(spent).toEqual({ 'category-1': 30 });
    expect(fallbackConvert).not.toHaveBeenCalled();
  });

  it('sums the month in the session user zone', () => {
    const spent = MonthlySpendingService.sumExpensesByCategory({
      transactions: [
        createTransaction({
          id: 'boundary',
          amount: 40,
          date: '2026-11-01T04:30:00.000Z',
        }),
        createTransaction({
          id: 'lima-nov',
          amount: 10,
          date: '2026-11-01T05:00:00.000Z',
        }),
      ],
      year: 2026,
      month: 10,
      timezone: 'America/Lima',
      baseCurrency: 'USD',
      accountsCurrencyMap: { 'account-1': 'USD' },
      convertFn,
    });

    expect(spent).toEqual({ 'category-1': 80 });
  });

  it('uses the supplied rate table for stored-rate rows instead of the hardcoded defaults', () => {
    const spent = MonthlySpendingService.sumExpensesByCategory({
      transactions: [
        createTransaction({ id: 'ves', amount: 400, exchangeRate: 4 }),
      ],
      year: 2025,
      month: 5,
      timezone: 'UTC',
      baseCurrency: 'PEN',
      accountsCurrencyMap: { 'account-1': 'VES' },
      convertFn,
      exchangeRates: { USD: 1, PEN: 3.4, VES: 39.5 },
    });

    // 400 VES / 4 = 100 USD * 3.40 = 340 PEN; the hardcoded default gives 375.
    expect(spent).toEqual({ 'category-1': 340 });
  });

  it('nets REIMBURSEMENT into its category without ever counting it as income', () => {
    const spent = MonthlySpendingService.sumExpensesByCategory({
      transactions: [
        createTransaction({ id: 'expense', amount: 100, type: 'EXPENSE' }),
        createTransaction({
          id: 'reimbursement',
          amount: 40,
          type: 'REIMBURSEMENT',
          settlementId: 'st-1',
        }),
        createTransaction({ id: 'income', amount: 5000, type: 'INCOME' }),
      ],
      year: 2025,
      month: 5,
      timezone: 'UTC',
      baseCurrency: 'USD',
      accountsCurrencyMap: { 'account-1': 'USD' },
      convertFn,
    });

    // convertFn doubles amounts: (100 - 40) * 2 = 120, never 100 + 40.
    expect(spent).toEqual({ 'category-1': 120 });
  });

  it('keeps REIMBURSEMENT rows in filterCurrentMonth so dashboard expense totals can net them', () => {
    const now = new Date('2026-09-15T12:00:00.000Z');
    const transactions = [
      createTransaction({
        id: 'reimbursement',
        type: 'REIMBURSEMENT',
        date: '2026-09-10T12:00:00.000Z',
      }),
      createTransaction({
        id: 'transfer',
        type: 'TRANSFER',
        date: '2026-09-10T12:00:00.000Z',
      }),
    ];

    expect(
      MonthlySpendingService.filterCurrentMonth(transactions, 'UTC', now).map(
        (tx) => tx.id,
      ),
    ).toEqual(['reimbursement']);
  });

  it('falls back to convertFn when there is no positive stored exchange rate', () => {
    const fallbackConvert = vi.fn(convertFn);
    const spent = MonthlySpendingService.sumExpensesByCategory({
      transactions: [createTransaction({ amount: 25, exchangeRate: 0 })],
      year: 2025,
      month: 5,
      timezone: 'UTC',
      baseCurrency: 'USD',
      accountsCurrencyMap: {},
      convertFn: fallbackConvert,
    });

    expect(spent).toEqual({ 'category-1': 50 });
    expect(fallbackConvert).toHaveBeenCalledWith(25, 'USD', 'USD');
  });

  describe('filterCurrentMonth', () => {
    // Reference instant: September 2026 in both UTC and Lima.
    const now = new Date('2026-09-15T12:00:00.000Z');
    // 2026-09-01T03:00Z is September 1 in UTC but August 31 22:00 in Lima.
    const utcSeptemberButLimaAugust = createTransaction({
      id: 'utc-september-lima-august',
      type: 'INCOME',
      date: '2026-09-01T03:00:00.000Z',
    });
    // 2026-10-01T03:00Z is October 1 in UTC but September 30 22:00 in Lima.
    const limaSeptemberButUtcOctober = createTransaction({
      id: 'lima-september-utc-october',
      type: 'EXPENSE',
      date: '2026-10-01T03:00:00.000Z',
    });
    const septemberInBoth = createTransaction({
      id: 'september',
      type: 'INCOME',
      date: '2026-09-10T12:00:00.000Z',
    });
    const august = createTransaction({
      id: 'august',
      type: 'EXPENSE',
      date: '2026-08-20T12:00:00.000Z',
    });
    const transferInSeptember = createTransaction({
      id: 'transfer',
      type: 'TRANSFER',
      date: '2026-09-12T12:00:00.000Z',
    });
    const transactions = [
      septemberInBoth,
      august,
      transferInSeptember,
      utcSeptemberButLimaAugust,
      limaSeptemberButUtcOctober,
    ];

    it('keeps only current-month income and expenses, excluding August and transfers', () => {
      expect(
        MonthlySpendingService.filterCurrentMonth(transactions, 'UTC', now).map(
          (tx) => tx.id,
        ),
      ).toEqual(['september', 'utc-september-lima-august']);
    });

    it('uses the user zone month boundaries at both ends of the month', () => {
      expect(
        MonthlySpendingService.filterCurrentMonth(
          transactions,
          'America/Lima',
          now,
        ).map((tx) => tx.id),
      ).toEqual(['september', 'lima-september-utc-october']);
    });

    it('falls back to UTC when the user has no zone', () => {
      expect(
        MonthlySpendingService.filterCurrentMonth(transactions, null, now).map(
          (tx) => tx.id,
        ),
      ).toEqual(['september', 'utc-september-lima-august']);
    });
  });
});
