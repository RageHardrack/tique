import { describe, expect, it } from 'vitest';

import type { Category } from '../entities/Category';
import { AnalyticsService } from './AnalyticsService';
import type { Transaction } from '../entities/Transaction';

describe('AnalyticsService', () => {
  const mockCategories: Category[] = [
    {
      id: 'cat-1',
      userId: 'user-1',
      name: 'Supermercado',
      type: 'EXPENSE',
      color: '#10B981',
      icon: 'i-heroicons-shopping-cart',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'cat-2',
      userId: 'user-1',
      name: 'Transporte',
      type: 'EXPENSE',
      color: '#3B82F6',
      icon: 'i-heroicons-truck',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const mockTransactions: Transaction[] = [
    {
      id: 'tx-1',
      userId: 'user-1',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      amount: 150,
      type: 'EXPENSE',
      date: '2026-08-20',
      createdAt: '2026-08-20',
      updatedAt: '2026-08-20',
    },
    {
      id: 'tx-2',
      userId: 'user-1',
      accountId: 'acc-1',
      categoryId: 'cat-2',
      amount: 50,
      type: 'EXPENSE',
      date: '2026-08-21',
      createdAt: '2026-08-21',
      updatedAt: '2026-08-21',
    },
    {
      id: 'tx-3',
      userId: 'user-1',
      accountId: 'acc-1',
      amount: 1000,
      type: 'INCOME',
      date: '2026-08-22',
      createdAt: '2026-08-22',
      updatedAt: '2026-08-22',
    },
  ];

  const accountsCurrencyMap = {
    'acc-1': 'USD',
  };

  const simpleConvertFn = (amount: number) => amount;
  const simpleFormatFn = (amount: number) => `$${amount.toFixed(2)}`;

  it('should calculate category breakdown percentages correctly', () => {
    const breakdown = AnalyticsService.calculateCategoryExpenses({
      transactions: mockTransactions,
      categories: mockCategories,
      accountsCurrencyMap,
      convertFn: simpleConvertFn,
      targetCurrency: 'USD',
      formatFn: simpleFormatFn,
    });

    expect(breakdown).toHaveLength(2);
    expect(breakdown[0].categoryName).toBe('Supermercado');
    expect(breakdown[0].amount).toBe(150);
    expect(breakdown[0].percentage).toBe(75); // 150 / 200 = 75%

    expect(breakdown[1].categoryName).toBe('Transporte');
    expect(breakdown[1].amount).toBe(50);
    expect(breakdown[1].percentage).toBe(25); // 50 / 200 = 25%
  });

  it('should return empty array if there are no expense transactions', () => {
    const breakdown = AnalyticsService.calculateCategoryExpenses({
      transactions: [mockTransactions[2]], // Only income
      categories: mockCategories,
      accountsCurrencyMap,
      convertFn: simpleConvertFn,
      targetCurrency: 'USD',
      formatFn: simpleFormatFn,
    });

    expect(breakdown).toEqual([]);
  });

  it('should calculate cashflow metrics and savings rate accurately', () => {
    const metrics = AnalyticsService.calculateCashflowMetrics(1000, 200);

    expect(metrics.totalIncome).toBe(1000);
    expect(metrics.totalExpenses).toBe(200);
    expect(metrics.netSavings).toBe(800);
    expect(metrics.savingsRate).toBe(80); // (800 / 1000) * 100
    expect(metrics.isPositive).toBe(true);
  });

  it('should handle negative cashflow when expenses exceed income', () => {
    const metrics = AnalyticsService.calculateCashflowMetrics(500, 800);

    expect(metrics.netSavings).toBe(-300);
    expect(metrics.savingsRate).toBe(-60); // (-300 / 500) * 100
    expect(metrics.isPositive).toBe(false);
  });

  it('should pass transaction exchangeRate to convertFn and preserve historical purchasing power in category breakdown', () => {
    const historicalTx: Transaction = {
      id: 'tx-ves',
      userId: 'user-1',
      accountId: 'acc-ves',
      categoryId: 'cat-2',
      amount: 27941.41,
      exchangeRate: 798.33,
      type: 'EXPENSE',
      date: '2026-09-01',
      createdAt: '2026-09-01',
      updatedAt: '2026-09-01',
    };

    const convertCalls: any[] = [];
    const convertFn = (
      amount: number,
      from: string,
      to: any,
      rate?: number | null,
    ) => {
      convertCalls.push({ amount, from, to, rate });
      if (rate) return Number((amount / rate).toFixed(2));
      return amount;
    };

    const breakdown = AnalyticsService.calculateCategoryExpenses({
      transactions: [historicalTx],
      categories: mockCategories,
      accountsCurrencyMap: { 'acc-ves': 'VES' },
      convertFn,
      targetCurrency: 'USD',
      formatFn: simpleFormatFn,
    });

    expect(convertCalls).toHaveLength(1);
    expect(convertCalls[0].rate).toBe(798.33);
    expect(breakdown[0].amount).toBe(35);
  });

  describe('calculatePeriodicTrends in the session user zone (S1)', () => {
    const tx = (
      id: string,
      date: string,
      type: 'INCOME' | 'EXPENSE',
      amount: number,
    ): Transaction => ({
      id,
      userId: 'user-1',
      accountId: 'acc-pen',
      amount,
      type,
      date,
      createdAt: date,
      updatedAt: date,
    });

    const transactions: Transaction[] = [
      tx('nov-1', '2026-11-01T00:00:00.000Z', 'INCOME', 100),
      tx('oct-1', '2026-10-01T00:00:00.000Z', 'INCOME', 50),
      tx('oct-15', '2026-10-15T17:00:00.000Z', 'EXPENSE', 20),
      tx('sep-15', '2026-09-15T17:00:00.000Z', 'EXPENSE', 10),
      tx('aug-20', '2026-08-20T17:00:00.000Z', 'INCOME', 5),
    ];

    const summarize = (timezone: string | null) =>
      AnalyticsService.calculatePeriodicTrends({
        transactions,
        accountsCurrencyMap: { 'acc-pen': 'PEN' },
        convertFn: (amount) => amount,
        targetCurrency: 'PEN',
        timezone,
      }).map(({ periodKey, periodLabel, income, expenses }) => ({
        periodKey,
        periodLabel,
        income,
        expenses,
      }));

    it('keeps the stored calendar day for a user without a zone', () => {
      expect(summarize('UTC')).toEqual([
        {
          periodKey: '2026-08',
          periodLabel: 'ago 2026',
          income: 5,
          expenses: 0,
        },
        {
          periodKey: '2026-09',
          periodLabel: 'sep 2026',
          income: 0,
          expenses: 10,
        },
        {
          periodKey: '2026-10',
          periodLabel: 'oct 2026',
          income: 50,
          expenses: 20,
        },
        {
          periodKey: '2026-11',
          periodLabel: 'nov 2026',
          income: 100,
          expenses: 0,
        },
      ]);
    });

    it('buckets each movement in the month of the instant in the user zone', () => {
      expect(summarize('America/Lima')).toEqual([
        {
          periodKey: '2026-08',
          periodLabel: 'ago 2026',
          income: 5,
          expenses: 0,
        },
        {
          periodKey: '2026-09',
          periodLabel: 'sep 2026',
          income: 50,
          expenses: 10,
        },
        {
          periodKey: '2026-10',
          periodLabel: 'oct 2026',
          income: 100,
          expenses: 20,
        },
      ]);
    });

    it('splits the boundary instant between Lima and Caracas', () => {
      const boundary = [
        tx('boundary', '2026-11-01T04:30:00.000Z', 'INCOME', 10),
      ];
      const keyFor = (timezone: string | null) =>
        AnalyticsService.calculatePeriodicTrends({
          transactions: boundary,
          accountsCurrencyMap: { 'acc-pen': 'PEN' },
          convertFn: (amount) => amount,
          targetCurrency: 'PEN',
          timezone,
        })[0]?.periodKey;

      expect(keyFor('America/Lima')).toBe('2026-10');
      expect(keyFor('America/Caracas')).toBe('2026-11');
      expect(keyFor(null)).toBe('2026-11');
    });
  });

  it('nets REIMBURSEMENT into the category expense breakdown and never counts it as income', () => {
    const reimbursement: Transaction = {
      id: 'tx-reimb',
      userId: 'user-1',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      amount: 60,
      type: 'REIMBURSEMENT',
      settlementId: 'st-1',
      date: '2026-08-23',
      createdAt: '2026-08-23',
      updatedAt: '2026-08-23',
    };

    const breakdown = AnalyticsService.calculateCategoryExpenses({
      transactions: [mockTransactions[0], reimbursement, mockTransactions[2]],
      categories: mockCategories,
      accountsCurrencyMap,
      convertFn: simpleConvertFn,
      targetCurrency: 'USD',
      formatFn: simpleFormatFn,
    });

    expect(breakdown).toHaveLength(1);
    expect(breakdown[0].categoryName).toBe('Supermercado');
    expect(breakdown[0].amount).toBe(90);
    expect(breakdown[0].percentage).toBe(100);
  });

  it('nets REIMBURSEMENT from periodic trend expenses and leaves income untouched', () => {
    const reimbursement: Transaction = {
      id: 'tx-reimb',
      userId: 'user-1',
      accountId: 'acc-1',
      amount: 20,
      type: 'REIMBURSEMENT',
      settlementId: 'st-1',
      date: '2026-08-25',
      createdAt: '2026-08-25',
      updatedAt: '2026-08-25',
    };

    const trends = AnalyticsService.calculatePeriodicTrends({
      transactions: [mockTransactions[0], reimbursement, mockTransactions[2]],
      accountsCurrencyMap,
      convertFn: simpleConvertFn,
      targetCurrency: 'USD',
      timezone: 'UTC',
    });

    expect(trends).toHaveLength(1);
    expect(trends[0].income).toBe(1000);
    expect(trends[0].expenses).toBe(130);
  });

  it('should pass transaction exchangeRate to convertFn in periodic trends', () => {
    const historicalTxs: Transaction[] = [
      {
        id: 'tx-ves-1',
        userId: 'user-1',
        accountId: 'acc-ves',
        amount: 27941.41,
        exchangeRate: 798.33,
        type: 'EXPENSE',
        date: '2026-09-01T10:00:00Z',
        createdAt: '2026-09-01',
        updatedAt: '2026-09-01',
      },
    ];

    const convertCalls: any[] = [];
    const convertFn = (
      amount: number,
      from: string,
      to: any,
      rate?: number | null,
    ) => {
      convertCalls.push({ amount, from, to, rate });
      if (rate) return Number((amount / rate).toFixed(2));
      return amount;
    };

    const trends = AnalyticsService.calculatePeriodicTrends({
      transactions: historicalTxs,
      accountsCurrencyMap: { 'acc-ves': 'VES' },
      convertFn,
      targetCurrency: 'USD',
    });

    expect(convertCalls).toHaveLength(1);
    expect(convertCalls[0].rate).toBe(798.33);
    expect(trends[0].expenses).toBe(35);
  });
});
