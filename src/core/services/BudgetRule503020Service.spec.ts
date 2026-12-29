import { describe, expect, it } from 'vitest';

import type { Budget } from '../entities/Budget';
import type { Category } from '../entities/Category';
import { CurrencyConverter } from './CurrencyConverter';
import type { Transaction } from '../entities/Transaction';
import { BudgetRule503020Service } from './BudgetRule503020Service';

describe('BudgetRule503020Service (50/30/20 Monthly Budgeting Engine)', () => {
  const mockCategories: Category[] = [
    {
      id: 'cat-rent',
      userId: 'u1',
      name: 'Alquiler Departamento',
      type: 'EXPENSE',
      budgetGroup: 'NEEDS',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'cat-utilities',
      userId: 'u1',
      name: 'Servicios de Luz & Agua',
      type: 'EXPENSE',
      budgetGroup: 'NEEDS',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'cat-dining',
      userId: 'u1',
      name: 'Restaurantes & Salidas',
      type: 'EXPENSE',
      budgetGroup: 'WANTS',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'cat-invest',
      userId: 'u1',
      name: 'Fondos de Inversión',
      type: 'EXPENSE',
      budgetGroup: 'SAVINGS',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'cat-misc',
      userId: 'u1',
      name: 'Varios no clasificados',
      type: 'EXPENSE',
      budgetGroup: 'UNASSIGNED',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const mockBudgets: Budget[] = [
    {
      id: 'b-rent',
      userId: 'u1',
      categoryId: 'cat-rent',
      amount: 1500,
      currency: 'PEN',
      period: 'MONTHLY',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'b-utilities',
      userId: 'u1',
      categoryId: 'cat-utilities',
      amount: 300,
      currency: 'PEN',
      period: 'MONTHLY',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'b-dining',
      userId: 'u1',
      categoryId: 'cat-dining',
      amount: 800,
      currency: 'PEN',
      period: 'MONTHLY',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const mockTransactions: Transaction[] = [
    // Monthly Incomes
    {
      id: 'tx-inc-1',
      userId: 'u1',
      accountId: 'acc-1',
      amount: 4000,
      type: 'INCOME',
      date: '2026-08-05T00:00:00.000Z',
      note: 'Sueldo mensual',
      createdAt: '2026-08-05T00:00:00.000Z',
      updatedAt: '2026-08-05T00:00:00.000Z',
    },
    // Needs expenses
    {
      id: 'tx-exp-1',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: 'cat-rent',
      amount: 1500,
      type: 'EXPENSE',
      date: '2026-08-06T00:00:00.000Z',
      note: 'Pago alquiler',
      createdAt: '2026-08-06T00:00:00.000Z',
      updatedAt: '2026-08-06T00:00:00.000Z',
    },
    {
      id: 'tx-exp-2',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: 'cat-utilities',
      amount: 250,
      type: 'EXPENSE',
      date: '2026-08-10T00:00:00.000Z',
      note: 'Luz y agua',
      createdAt: '2026-08-10T00:00:00.000Z',
      updatedAt: '2026-08-10T00:00:00.000Z',
    },
    // Wants expenses
    {
      id: 'tx-exp-3',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: 'cat-dining',
      amount: 600,
      type: 'EXPENSE',
      date: '2026-08-15T00:00:00.000Z',
      note: 'Cena fin de semana',
      createdAt: '2026-08-15T00:00:00.000Z',
      updatedAt: '2026-08-15T00:00:00.000Z',
    },
    // Savings transfer / expense
    {
      id: 'tx-exp-4',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: 'cat-invest',
      amount: 500,
      type: 'EXPENSE',
      date: '2026-08-20T00:00:00.000Z',
      note: 'Aporte ETF',
      createdAt: '2026-08-20T00:00:00.000Z',
      updatedAt: '2026-08-20T00:00:00.000Z',
    },
    // Unassigned expense
    {
      id: 'tx-exp-5',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: 'cat-misc',
      amount: 100,
      type: 'EXPENSE',
      date: '2026-08-22T00:00:00.000Z',
      note: 'Gasto no clasificado',
      createdAt: '2026-08-22T00:00:00.000Z',
      updatedAt: '2026-08-22T00:00:00.000Z',
    },
    // Expense in another month (July) - should be ignored
    {
      id: 'tx-exp-old',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: 'cat-rent',
      amount: 1500,
      type: 'EXPENSE',
      date: '2026-07-06T00:00:00.000Z',
      note: 'Alquiler Julio',
      createdAt: '2026-07-06T00:00:00.000Z',
      updatedAt: '2026-07-06T00:00:00.000Z',
    },
  ];

  it('calculates 50/30/20 targets and actuals accurately for August 2026', () => {
    const report = BudgetRule503020Service.calculate({
      transactions: mockTransactions,
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 8,
      timezone: 'UTC',
    });

    // Total Monthly Income = 4000
    expect(report.totalIncome).toBe(4000);

    // 50% Needs
    expect(report.needs.targetAmount).toBe(2000); // 4000 * 0.50
    expect(report.needs.actualSpent).toBe(1750); // 1500 + 250
    expect(report.needs.budgetedAmount).toBe(1800); // 1500 + 300
    expect(report.needs.actualPercentage).toBeCloseTo(43.75); // 1750 / 4000 = 43.75%
    expect(report.needs.status).toBe('HEALTHY');

    // 30% Wants
    expect(report.wants.targetAmount).toBe(1200); // 4000 * 0.30
    expect(report.wants.actualSpent).toBe(600); // 600
    expect(report.wants.budgetedAmount).toBe(800);
    expect(report.wants.actualPercentage).toBeCloseTo(15); // 600 / 4000 = 15%
    expect(report.wants.status).toBe('HEALTHY');

    // 20% Savings
    expect(report.savings.targetAmount).toBe(800); // 4000 * 0.20
    expect(report.savings.actualSpent).toBe(500); // 500
    expect(report.savings.actualPercentage).toBeCloseTo(12.5); // 500 / 4000 = 12.5%

    // Unassigned
    expect(report.unassigned.actualSpent).toBe(100);

    // Fixed expenses breakdown list
    expect(report.fixedExpensesBreakdown.length).toBe(2);
    expect(report.fixedExpensesBreakdown[0].category.name).toBe(
      'Alquiler Departamento',
    );
    expect(report.fixedExpensesBreakdown[0].spent).toBe(1500);
    expect(report.fixedExpensesBreakdown[1].category.name).toBe(
      'Servicios de Luz & Agua',
    );
    expect(report.fixedExpensesBreakdown[1].spent).toBe(250);
  });

  it('buckets the boundary instant into the session user month (S1)', () => {
    // 2026-11-01T04:30Z is October 31 at 23:30 in Lima and November 1 at
    // 00:30 in Caracas.
    const boundaryTransactions: Transaction[] = [
      {
        id: 'tx-boundary-income',
        userId: 'u1',
        accountId: 'acc-1',
        amount: 1000,
        type: 'INCOME',
        date: '2026-11-01T04:30:00.000Z',
        createdAt: '2026-11-01T04:30:00.000Z',
        updatedAt: '2026-11-01T04:30:00.000Z',
      },
      {
        id: 'tx-boundary-expense',
        userId: 'u1',
        accountId: 'acc-1',
        categoryId: 'cat-dining',
        amount: 100,
        type: 'EXPENSE',
        date: '2026-11-01T04:30:00.000Z',
        createdAt: '2026-11-01T04:30:00.000Z',
        updatedAt: '2026-11-01T04:30:00.000Z',
      },
    ];

    const limaOctober = BudgetRule503020Service.calculate({
      transactions: boundaryTransactions,
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 10,
      timezone: 'America/Lima',
    });
    expect(limaOctober.totalIncome).toBe(1000);
    expect(limaOctober.wants.actualSpent).toBe(100);

    const limaNovember = BudgetRule503020Service.calculate({
      transactions: boundaryTransactions,
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 11,
      timezone: 'America/Lima',
    });
    expect(limaNovember.totalIncome).toBe(0);

    const caracasNovember = BudgetRule503020Service.calculate({
      transactions: boundaryTransactions,
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 11,
      timezone: 'America/Caracas',
    });
    expect(caracasNovember.totalIncome).toBe(1000);

    const caracasOctober = BudgetRule503020Service.calculate({
      transactions: boundaryTransactions,
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 10,
      timezone: 'America/Caracas',
    });
    expect(caracasOctober.totalIncome).toBe(0);

    const utcNovember = BudgetRule503020Service.calculate({
      transactions: boundaryTransactions,
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 11,
      timezone: null,
    });
    expect(utcNovember.totalIncome).toBe(1000);
  });

  it('handles zero income gracefully without division by zero', () => {
    const report = BudgetRule503020Service.calculate({
      transactions: [],
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 8,
      timezone: 'UTC',
    });

    expect(report.totalIncome).toBe(0);
    expect(report.needs.targetAmount).toBe(0);
    expect(report.needs.actualPercentage).toBe(0);
    expect(report.wants.targetAmount).toBe(0);
    expect(report.wants.actualPercentage).toBe(0);
    expect(report.savings.targetAmount).toBe(0);
    expect(report.savings.actualPercentage).toBe(0);
  });

  it('uses expectedIncome as the base for a future month (criterion 25)', () => {
    const futureTransactions: Transaction[] = [
      {
        id: 'tx-future-income',
        userId: 'u1',
        accountId: 'acc-1',
        amount: 9999,
        type: 'INCOME',
        date: '2099-01-05T00:00:00.000Z',
        createdAt: '2099-01-05T00:00:00.000Z',
        updatedAt: '2099-01-05T00:00:00.000Z',
      },
    ];

    const report = BudgetRule503020Service.calculate({
      transactions: futureTransactions,
      categories: mockCategories,
      budgets: [],
      year: 2099,
      month: 1,
      timezone: 'UTC',
      expectedIncome: 3000,
    });

    expect(report.incomeBasis).toBe('EXPECTED');
    expect(report.expectedIncome).toBe(3000);
    expect(report.totalIncome).toBe(9999);
    expect(report.needs.targetAmount).toBe(1500);
    expect(report.wants.targetAmount).toBe(900);
    expect(report.savings.targetAmount).toBe(600);
  });

  it('prefers actual income for a current or past month regardless of expectedIncome (criterion 26)', () => {
    const pastTransactions: Transaction[] = [
      {
        id: 'tx-past-income',
        userId: 'u1',
        accountId: 'acc-1',
        amount: 4000,
        type: 'INCOME',
        date: '2020-08-05T00:00:00.000Z',
        createdAt: '2020-08-05T00:00:00.000Z',
        updatedAt: '2020-08-05T00:00:00.000Z',
      },
      {
        id: 'tx-past-rent',
        userId: 'u1',
        accountId: 'acc-1',
        categoryId: 'cat-rent',
        amount: 2000,
        type: 'EXPENSE',
        date: '2020-08-06T00:00:00.000Z',
        createdAt: '2020-08-06T00:00:00.000Z',
        updatedAt: '2020-08-06T00:00:00.000Z',
      },
    ];

    const report = BudgetRule503020Service.calculate({
      transactions: pastTransactions,
      categories: mockCategories,
      budgets: [],
      year: 2020,
      month: 8,
      timezone: 'UTC',
      expectedIncome: 9000,
    });

    expect(report.incomeBasis).toBe('ACTUAL');
    expect(report.totalIncome).toBe(4000);
    expect(report.expectedIncome).toBe(9000);
    expect(report.needs.targetAmount).toBe(2000);
    expect(report.needs.actualPercentage).toBeCloseTo(50);
  });

  it('falls back to expectedIncome for a current or past month with no actual income (criterion 27)', () => {
    const report = BudgetRule503020Service.calculate({
      transactions: [],
      categories: mockCategories,
      budgets: [],
      year: 2020,
      month: 8,
      timezone: 'UTC',
      expectedIncome: 2000,
    });

    expect(report.incomeBasis).toBe('EXPECTED');
    expect(report.totalIncome).toBe(0);
    expect(report.expectedIncome).toBe(2000);
    expect(report.needs.targetAmount).toBe(1000);
    expect(report.wants.targetAmount).toBe(600);
    expect(report.savings.targetAmount).toBe(400);
  });

  it('converts budgets and transactions to the base currency before applying the rule (criterion 28)', () => {
    const budgets: Budget[] = [
      {
        id: 'b-rent',
        userId: 'u1',
        categoryId: 'cat-rent',
        amount: 300,
        currency: 'USD',
        period: 'MONTHLY',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];
    const transactions: Transaction[] = [
      {
        id: 'tx-income-pen',
        userId: 'u1',
        accountId: 'acc-pen',
        amount: 1000,
        type: 'INCOME',
        date: '2020-08-05T00:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx-expense-usd',
        userId: 'u1',
        accountId: 'acc-usd',
        categoryId: 'cat-rent',
        amount: 100,
        type: 'EXPENSE',
        date: '2020-08-06T00:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const report = BudgetRule503020Service.calculate({
      transactions,
      categories: mockCategories,
      budgets,
      year: 2020,
      month: 8,
      timezone: 'UTC',
      baseCurrency: 'PEN',
      accountsCurrencyMap: { 'acc-pen': 'PEN', 'acc-usd': 'USD' },
      convertFn: (amount, from, to) =>
        CurrencyConverter.convert(amount, from, to),
    });

    expect(report.totalIncome).toBe(1000);
    expect(report.totalExpense).toBe(375);
    expect(report.needs.budgetedAmount).toBe(1125);
    expect(report.needs.actualSpent).toBe(375);
    expect(report.needs.targetAmount).toBe(500);
    expect(report.needs.actualPercentage).toBeCloseTo(37.5);
    expect(report.needs.categories[0].budgeted).toBe(1125);
    expect(report.needs.categories[0].percentageOfIncome).toBeCloseTo(37.5);
  });

  it('converts transactions through CurrencyConverter with the row type (criterion 28)', () => {
    const transactions: Transaction[] = [
      {
        id: 'tx-usd-income',
        userId: 'u1',
        accountId: 'acc-usd',
        amount: 100,
        exchangeRate: 3.4,
        type: 'INCOME',
        date: '2020-08-05T00:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx-usd-expense',
        userId: 'u1',
        accountId: 'acc-usd',
        categoryId: 'cat-rent',
        amount: 10,
        type: 'EXPENSE',
        date: '2020-08-06T00:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const report = BudgetRule503020Service.calculate({
      transactions,
      categories: mockCategories,
      budgets: [],
      year: 2020,
      month: 8,
      timezone: 'UTC',
      baseCurrency: 'VES',
      accountsCurrencyMap: { 'acc-usd': 'USD' },
      convertFn: (amount, from, to) =>
        CurrencyConverter.convert(amount, from, to),
    });

    // A USD INCOME stores SUNAT's PEN-per-USD rate, never VES per USD.
    expect(report.totalIncome).toBe(100 * 39.5);
    expect(report.totalExpense).toBe(10 * 39.5);
    expect(report.needs.actualSpent).toBe(10 * 39.5);
  });

  it('keeps every existing field identical without expectedIncome on a single-currency fixture (criterion 29)', () => {
    const legacy = BudgetRule503020Service.calculate({
      transactions: mockTransactions,
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 8,
      timezone: 'UTC',
    });

    const report = BudgetRule503020Service.calculate({
      transactions: mockTransactions,
      categories: mockCategories,
      budgets: mockBudgets,
      year: 2026,
      month: 8,
      timezone: 'UTC',
      baseCurrency: 'PEN',
      accountsCurrencyMap: { 'acc-1': 'PEN' },
      convertFn: (amount) => amount,
    });

    const legacyFields: Record<string, unknown> = { ...legacy };
    delete legacyFields.incomeBasis;
    delete legacyFields.expectedIncome;
    const reportFields: Record<string, unknown> = { ...report };
    delete reportFields.incomeBasis;
    delete reportFields.expectedIncome;

    expect(reportFields).toEqual(legacyFields);
    expect(report.incomeBasis).toBe('ACTUAL');
    expect(report.expectedIncome).toBe(0);
  });

  it('converts actual rows with the supplied rate table, not the hardcoded defaults', () => {
    const liveRates = { USD: 1, PEN: 3.4, VES: 39.5 };
    const transactions: Transaction[] = [
      {
        id: 'tx-pen-income',
        userId: 'u1',
        accountId: 'acc-pen',
        amount: 340,
        type: 'INCOME',
        date: '2020-08-05T00:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const report = BudgetRule503020Service.calculate({
      transactions,
      categories: mockCategories,
      budgets: [],
      year: 2020,
      month: 8,
      timezone: 'UTC',
      baseCurrency: 'USD',
      accountsCurrencyMap: { 'acc-pen': 'PEN' },
      convertFn: (amount, from, to) =>
        CurrencyConverter.convert(amount, from, to, liveRates),
      exchangeRates: liveRates,
    });

    // 340 PEN / 3.40 = 100 USD; the hardcoded 3.75 default would give 90.67.
    expect(report.totalIncome).toBe(100);
    expect(report.incomeBasis).toBe('ACTUAL');
    expect(report.needs.targetAmount).toBe(50);
  });
});


describe('BudgetRule503020Service — REIMBURSEMENT netting (D2, AC47)', () => {
  const categories: Category[] = [
    {
      id: 'cat-rent',
      userId: 'u1',
      name: 'Alquiler',
      type: 'EXPENSE',
      budgetGroup: 'NEEDS',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'cat-dining',
      userId: 'u1',
      name: 'Salidas',
      type: 'EXPENSE',
      budgetGroup: 'WANTS',
      createdAt: '',
      updatedAt: '',
    },
  ];

  it('excludes REIMBURSEMENT from the income base and nets it in the expense pillar', () => {
    const transactions: Transaction[] = [
      {
        id: 'tx-income',
        userId: 'u1',
        accountId: 'acc-1',
        amount: 1000,
        type: 'INCOME',
        date: '2026-01-05T12:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx-expense',
        userId: 'u1',
        accountId: 'acc-1',
        categoryId: 'cat-rent',
        amount: 600,
        type: 'EXPENSE',
        date: '2026-01-06T12:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx-reimbursement',
        userId: 'u1',
        accountId: 'acc-1',
        categoryId: 'cat-rent',
        amount: 200,
        type: 'REIMBURSEMENT',
        date: '2026-01-07T12:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx-dining',
        userId: 'u1',
        accountId: 'acc-1',
        categoryId: 'cat-dining',
        amount: 100,
        type: 'EXPENSE',
        date: '2026-01-08T12:00:00.000Z',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const report = BudgetRule503020Service.calculate({
      transactions,
      categories,
      budgets: [],
      year: 2026,
      month: 1,
      timezone: 'UTC',
    });

    expect(report.totalIncome).toBe(1000);
    expect(report.incomeBasis).toBe('ACTUAL');
    expect(report.needs.targetAmount).toBe(500);
    expect(report.needs.actualSpent).toBe(400);
    expect(report.needs.actualPercentage).toBeCloseTo(40);
    expect(report.wants.actualSpent).toBe(100);
    expect(report.totalExpense).toBe(500);
  });

  it('never counts a REIMBURSEMENT row as income even with no INCOME rows', () => {
    const report = BudgetRule503020Service.calculate({
      transactions: [
        {
          id: 'tx-reimbursement',
          userId: 'u1',
          accountId: 'acc-1',
          categoryId: 'cat-rent',
          amount: 200,
          type: 'REIMBURSEMENT',
          date: '2026-01-07T12:00:00.000Z',
          createdAt: '',
          updatedAt: '',
        },
      ],
      categories,
      budgets: [],
      year: 2026,
      month: 1,
      timezone: 'UTC',
      expectedIncome: 800,
    });

    expect(report.totalIncome).toBe(0);
    expect(report.incomeBasis).toBe('EXPECTED');
    expect(report.needs.targetAmount).toBe(400);
    expect(report.needs.actualSpent).toBe(-200);
  });
});
