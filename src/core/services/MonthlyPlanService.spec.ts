import { describe, expect, it } from 'vitest';

import type { Loan } from '../entities/Loan';
import type { Budget } from '../entities/Budget';
import type { SavingsGoal } from '../entities/Goal';
import { CurrencyConverter } from './CurrencyConverter';
import type { Transaction } from '../entities/Transaction';
import type { Category, CategoryType } from '../entities/Category';
import type { RecurringIncome } from '../entities/RecurringIncome';
import type {
  SharedBill,
  SharedBillTemplate,
} from '../entities/SharedExpense';
import type { Account, SupportedCurrency } from '../entities/Account';
import type {
  RecurrenceFrequency,
  Subscription,
} from '../entities/Subscription';
import {
  MonthlyPlanService,
  type MonthlyPlanParams,
  type MonthlyPlanReport,
} from './MonthlyPlanService';

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function account(overrides: Partial<Account> = {}): Account {
  return {
    id: nextId('acc'),
    userId: 'u1',
    name: 'Cuenta',
    type: 'CHECKING',
    balance: 0,
    currency: 'USD',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function category(
  id: string,
  name: string,
  type: CategoryType = 'EXPENSE',
): Category {
  return {
    id,
    userId: 'u1',
    name,
    type,
    createdAt: '',
    updatedAt: '',
  };
}

function transaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: nextId('tx'),
    userId: 'u1',
    accountId: 'acc-1',
    amount: 0,
    type: 'EXPENSE',
    date: '2026-01-15T12:00:00.000Z',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function budget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: nextId('budget'),
    userId: 'u1',
    categoryId: 'cat-food',
    amount: 0,
    currency: 'USD',
    period: 'MONTHLY',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function subscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: nextId('sub'),
    userId: 'u1',
    accountId: 'acc-1',
    categoryId: null,
    name: 'Suscripción',
    amount: 0,
    currency: 'USD',
    frequency: 'MONTHLY' as RecurrenceFrequency,
    customIntervalDays: null,
    nextDueDate: '2026-01-05',
    isActive: true,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function recurringIncome(
  overrides: Partial<RecurringIncome> = {},
): RecurringIncome {
  return {
    id: nextId('ri'),
    userId: 'u1',
    accountId: 'acc-1',
    categoryId: null,
    name: 'Ingreso',
    amount: 0,
    isEstimated: false,
    currency: 'USD',
    frequency: 'MONTHLY',
    customIntervalDays: null,
    nextDueDate: '2026-01-10',
    isActive: true,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function goal(overrides: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: nextId('goal'),
    userId: 'u1',
    name: 'Meta',
    targetAmount: 0,
    currentAmount: 0,
    currency: 'USD',
    targetDate: null,
    color: null,
    icon: null,
    priority: 'MEDIUM',
    isCompleted: false,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function loan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: nextId('loan'),
    userId: 'u1',
    personName: 'Banco',
    type: 'BORROWED',
    amount: 0,
    remainingAmount: 0,
    currency: 'USD',
    dueDate: null,
    status: 'PENDING',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function params(overrides: Partial<MonthlyPlanParams> = {}): MonthlyPlanParams {
  return {
    year: 2026,
    month: 1,
    timezone: 'UTC',
    baseCurrency: 'USD',
    accountsCurrencyMap: {},
    convertFn: (amount, from, to) =>
      CurrencyConverter.convert(amount, from, to),
    transactions: [],
    accounts: [],
    categories: [],
    budgets: [],
    subscriptions: [],
    recurringIncomes: [],
    goals: [],
    loans: [],
    ...overrides,
  };
}

function expectFreeFormula(report: MonthlyPlanReport): void {
  const { summary } = report;
  expect(summary.freeForUnforeseen).toBe(
    round2(
      summary.expectedIncome -
        summary.fixedAndBudgeted -
        summary.loanInstallments -
        summary.plannedSavings,
    ),
  );
  expect(summary.isDeficit).toBe(summary.freeForUnforeseen < 0);
}

describe('MonthlyPlanService — expected income (criteria 12, 21, 22)', () => {
  it('sums a 1000 MONTHLY recurring income and two 15 SEMIANNUAL subscriptions (criterion 12)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        recurringIncomes: [
          recurringIncome({
            amount: 1000,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-10',
          }),
        ],
        subscriptions: [
          subscription({
            amount: 15,
            frequency: 'SEMIANNUAL',
            nextDueDate: '2026-01-05',
          }),
          subscription({
            amount: 15,
            frequency: 'SEMIANNUAL',
            nextDueDate: '2026-01-20',
          }),
        ],
      }),
    );

    expect(report.summary.expectedIncome).toBe(1000);
    expect(report.summary.fixedAndBudgeted).toBe(30);
    expect(report.summary.freeForUnforeseen).toBe(1000 - 30);
    expectFreeFormula(report);
  });

  it('expands several occurrences and marks estimated income (D2)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        recurringIncomes: [
          recurringIncome({
            amount: 100,
            frequency: 'WEEKLY',
            nextDueDate: '2026-01-01',
            isEstimated: true,
          }),
        ],
      }),
    );

    const line = report.expectedIncome.lines[0];
    expect(line.occurrences).toBe(5);
    expect(line.planned).toBe(500);
    expect(line.isEstimated).toBe(true);
  });

  it('drops inactive recurring rows from the plan', () => {
    const report = MonthlyPlanService.calculate(
      params({
        recurringIncomes: [recurringIncome({ amount: 1000, isActive: false })],
        subscriptions: [
          subscription({ amount: 50, frequency: 'MONTHLY', isActive: false }),
        ],
      }),
    );

    expect(report.expectedIncome.lines).toEqual([]);
    expect(report.summary.expectedIncome).toBe(0);
    expect(report.summary.fixedAndBudgeted).toBe(0);
  });

  it('converts actual income with CurrencyConverter including the USD-income asymmetry (criterion 21)', () => {
    const vesBase = MonthlyPlanService.calculate(
      params({
        baseCurrency: 'VES',
        accountsCurrencyMap: { 'acc-usd': 'USD' },
        transactions: [
          transaction({
            accountId: 'acc-usd',
            type: 'INCOME',
            amount: 600,
            exchangeRate: 3.398,
            date: '2026-01-10T12:00:00.000Z',
          }),
        ],
      }),
    );
    // SUNAT's 3.398 PEN-per-USD buy rate is never read as VES per USD.
    expect(vesBase.summary.actualIncome).toBe(23700);

    const penBase = MonthlyPlanService.calculate(
      params({
        baseCurrency: 'PEN',
        accountsCurrencyMap: { 'acc-usd': 'USD' },
        transactions: [
          transaction({
            accountId: 'acc-usd',
            type: 'INCOME',
            amount: 600,
            exchangeRate: 3.398,
            date: '2026-01-10T12:00:00.000Z',
          }),
        ],
      }),
    );
    expect(penBase.summary.actualIncome).toBe(2250);

    const vesRow = MonthlyPlanService.calculate(
      params({
        baseCurrency: 'USD',
        accountsCurrencyMap: { 'acc-ves': 'VES' },
        transactions: [
          transaction({
            accountId: 'acc-ves',
            type: 'INCOME',
            amount: 3950,
            exchangeRate: 39.5,
            date: '2026-01-10T12:00:00.000Z',
          }),
        ],
      }),
    );
    expect(vesRow.summary.actualIncome).toBe(100);
  });

  it('classifies actual income by the session user zone (criterion 22)', () => {
    const row = transaction({
      type: 'INCOME',
      amount: 100,
      date: '2027-01-01T02:00:00.000Z',
    });

    const utc = MonthlyPlanService.calculate(
      params({
        year: 2027,
        month: 1,
        timezone: 'UTC',
        transactions: [row],
      }),
    );
    expect(utc.summary.actualIncome).toBe(100);

    const lima = MonthlyPlanService.calculate(
      params({
        year: 2027,
        month: 1,
        timezone: 'America/Lima',
        transactions: [row],
      }),
    );
    expect(lima.summary.actualIncome).toBe(0);
  });
});

describe('MonthlyPlanService — category commitments (criteria 13, 14)', () => {
  const categories = [category('cat-food', 'Comida')];

  it('keeps planned = budget when subscriptions due stay below it (criterion 13)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories,
        budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
        subscriptions: [
          subscription({
            categoryId: 'cat-food',
            amount: 300,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-05',
          }),
        ],
      }),
    );

    const lines = report.categoryCommitments.lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].key).toBe('cat-food');
    expect(lines[0].planned).toBe(500);
    expect(lines[0].warning).toBeUndefined();
    expect(report.summary.fixedAndBudgeted).toBe(500);
    expect(report.summary.freeForUnforeseen).toBe(-500);
    expectFreeFormula(report);
  });

  it('uses the subscriptions floor and warns when they exceed the budget (criterion 13)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories,
        budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
        subscriptions: [
          subscription({
            categoryId: 'cat-food',
            amount: 700,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-05',
          }),
        ],
      }),
    );

    const lines = report.categoryCommitments.lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].planned).toBe(700);
    expect(lines[0].warning).toBe('SUBSCRIPTIONS_EXCEED_BUDGET');
    expect(report.summary.fixedAndBudgeted).toBe(700);
    expectFreeFormula(report);
  });

  it('counts an uncategorized subscription once and never inside a category line (criterion 14)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories,
        budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
        subscriptions: [
          subscription({
            categoryId: null,
            name: 'Gimnasio',
            amount: 40,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-08',
          }),
        ],
      }),
    );

    const categoryLines = report.categoryCommitments.lines.filter(
      (line) => line.key !== '__uncategorized__',
    );
    const uncategorized = report.categoryCommitments.lines.find(
      (line) => line.key === '__uncategorized__',
    );

    expect(categoryLines).toHaveLength(1);
    expect(categoryLines[0].planned).toBe(500);
    expect(uncategorized?.label).toBe('Suscripciones sin categoría');
    expect(uncategorized?.planned).toBe(40);
    expect(report.summary.fixedAndBudgeted).toBe(540);
    expectFreeFormula(report);
  });

  it('reports uncategorized actual spend with planned 0', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories,
        transactions: [
          transaction({
            categoryId: null,
            type: 'EXPENSE',
            amount: 50,
          }),
        ],
      }),
    );

    const lines = report.categoryCommitments.lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].key).toBe('__uncategorized__');
    expect(lines[0].label).toBe('Sin categoría');
    expect(lines[0].planned).toBe(0);
    expect(lines[0].actual).toBe(50);
    expect(lines[0].deviation).toBe(50);
    expect(report.categoryCommitments.totalPlanned).toBe(0);
    expect(report.categoryCommitments.totalActual).toBe(50);
  });

  it('sums category actuals from the month expenses', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories,
        budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
        transactions: [
          transaction({
            categoryId: 'cat-food',
            type: 'EXPENSE',
            amount: 120,
            date: '2026-01-12T12:00:00.000Z',
          }),
          transaction({
            categoryId: 'cat-food',
            type: 'EXPENSE',
            amount: 999,
            date: '2025-12-12T12:00:00.000Z',
          }),
        ],
      }),
    );

    const line = report.categoryCommitments.lines[0];
    expect(line.actual).toBe(120);
    expect(line.deviation).toBe(-380);
    expect(report.categoryCommitments.totalActual).toBe(120);
  });
});

describe('MonthlyPlanService — income lines (criterion 17, D5)', () => {
  it('links receipt actuals per recurring income and reports deviations', () => {
    const first = recurringIncome({
      id: 'ri-1',
      name: 'Sueldo',
      amount: 1000,
      nextDueDate: '2026-01-01',
    });
    const second = recurringIncome({
      id: 'ri-2',
      name: 'Freelance',
      amount: 500,
      nextDueDate: '2026-01-15',
    });

    const report = MonthlyPlanService.calculate(
      params({
        recurringIncomes: [first, second],
        transactions: [
          transaction({
            type: 'INCOME',
            amount: 800,
            recurringIncomeId: 'ri-1',
            date: '2026-01-05T12:00:00.000Z',
          }),
        ],
      }),
    );

    const firstLine = report.expectedIncome.lines.find((l) => l.key === 'ri-1');
    const secondLine = report.expectedIncome.lines.find(
      (l) => l.key === 'ri-2',
    );

    expect(firstLine?.planned).toBe(1000);
    expect(firstLine?.actual).toBe(800);
    expect(firstLine?.deviation).toBe(-200);
    expect(secondLine?.planned).toBe(500);
    expect(secondLine?.actual).toBe(0);
    expect(secondLine?.deviation).toBe(-500);
    expect(report.expectedIncome.totalActual).toBe(800);
  });

  it('counts unlinked INCOME transactions in the section actual only', () => {
    const report = MonthlyPlanService.calculate(
      params({
        recurringIncomes: [
          recurringIncome({
            id: 'ri-1',
            amount: 1000,
            nextDueDate: '2026-01-01',
          }),
        ],
        transactions: [
          transaction({
            type: 'INCOME',
            amount: 800,
            recurringIncomeId: 'ri-1',
            date: '2026-01-05T12:00:00.000Z',
          }),
          transaction({
            type: 'INCOME',
            amount: 150,
            recurringIncomeId: null,
            date: '2026-01-06T12:00:00.000Z',
          }),
        ],
      }),
    );

    expect(report.expectedIncome.lines).toHaveLength(1);
    expect(report.expectedIncome.lines[0].actual).toBe(800);
    expect(report.expectedIncome.totalActual).toBe(950);
    expect(report.summary.actualIncome).toBe(950);
  });
});

describe('MonthlyPlanService — loans (D9)', () => {
  it('plans a BORROWED loan due this month at its remaining amount', () => {
    const report = MonthlyPlanService.calculate(
      params({
        loans: [
          loan({
            id: 'loan-1',
            personName: 'Banco',
            remainingAmount: 300,
            dueDate: '2026-01-20',
            payments: [
              {
                id: 'p-1',
                loanId: 'loan-1',
                amount: 100,
                date: '2026-01-10',
                createdAt: '',
              },
              {
                id: 'p-2',
                loanId: 'loan-1',
                amount: 70,
                date: '2025-12-10',
                createdAt: '',
              },
            ],
          }),
        ],
      }),
    );

    expect(report.loanInstallments.lines).toHaveLength(1);
    expect(report.loanInstallments.lines[0].planned).toBe(300);
    expect(report.loanInstallments.lines[0].actual).toBe(100);
    expect(report.summary.loanInstallments).toBe(300);
    expectFreeFormula(report);
  });

  it('excludes LENT, PAID and CANCELLED loans and other months', () => {
    const report = MonthlyPlanService.calculate(
      params({
        loans: [
          loan({ remainingAmount: 500, dueDate: '2026-01-20', type: 'LENT' }),
          loan({ remainingAmount: 500, dueDate: '2026-01-20', status: 'PAID' }),
          loan({
            remainingAmount: 500,
            dueDate: '2026-01-20',
            status: 'CANCELLED',
          }),
          loan({ remainingAmount: 500, dueDate: '2026-02-20' }),
        ],
      }),
    );

    expect(report.loanInstallments.lines).toEqual([]);
    expect(report.summary.loanInstallments).toBe(0);
  });

  it('uses installments due this month when the payload carries them', () => {
    const report = MonthlyPlanService.calculate(
      params({
        loans: [
          loan({
            id: 'loan-inst',
            remainingAmount: 9999,
            dueDate: '2026-01-20',
            installments: [
              {
                installmentNumber: 1,
                dueDate: '2026-01-10',
                amount: 100,
                principalAmount: 90,
                interestAmount: 10,
                status: 'PENDIENTE',
              },
              {
                installmentNumber: 2,
                dueDate: '2026-01-25',
                amount: 150,
                principalAmount: 140,
                interestAmount: 10,
                status: 'VENCIDA',
              },
              {
                installmentNumber: 3,
                dueDate: '2026-01-30',
                amount: 400,
                principalAmount: 390,
                interestAmount: 10,
                status: 'PAGADA',
              },
              {
                installmentNumber: 4,
                dueDate: '2026-02-10',
                amount: 500,
                principalAmount: 490,
                interestAmount: 10,
                status: 'PENDIENTE',
              },
            ],
          }),
        ],
      }),
    );

    expect(report.loanInstallments.lines).toHaveLength(1);
    expect(report.loanInstallments.lines[0].planned).toBe(250);
  });
});

describe('MonthlyPlanService — planned savings (criterion 16, D6)', () => {
  it('spreads a goal over the remaining calendar months and reports actual null', () => {
    const report = MonthlyPlanService.calculate(
      params({
        goals: [
          goal({
            id: 'goal-1',
            name: 'Viaje',
            targetAmount: 1200,
            currentAmount: 0,
            targetDate: '2026-06-15',
          }),
          goal({ id: 'goal-2', name: 'Sin fecha', targetDate: null }),
        ],
      }),
    );

    const trip = report.plannedSavings.lines.find((l) => l.key === 'goal-1');
    const undated = report.plannedSavings.lines.find((l) => l.key === 'goal-2');

    expect(trip?.planned).toBe(200);
    expect(trip?.actual).toBeNull();
    expect(trip?.deviation).toBeNull();
    expect(undated?.planned).toBe(0);
    expect(report.plannedSavings.totalActual).toBeNull();
    expect(report.plannedSavings.totalDeviation).toBeNull();
    expect(report.summary.plannedSavings).toBe(200);
    expectFreeFormula(report);
  });

  it('contributes 0 for completed goals, reached goals and past target months', () => {
    const report = MonthlyPlanService.calculate(
      params({
        goals: [
          goal({
            id: 'done',
            targetAmount: 1200,
            targetDate: '2026-06-15',
            isCompleted: true,
          }),
          goal({
            id: 'reached',
            targetAmount: 1200,
            currentAmount: 1200,
            targetDate: '2026-06-15',
          }),
          goal({
            id: 'past',
            targetAmount: 1200,
            targetDate: '2025-12-15',
          }),
        ],
      }),
    );

    for (const line of report.plannedSavings.lines) {
      expect(line.planned).toBe(0);
      expect(line.actual).toBeNull();
    }
    expect(report.summary.plannedSavings).toBe(0);
  });
});

describe('MonthlyPlanService — card payments reminder (criterion 18, D11)', () => {
  const categories = [category('cat-food', 'Comida')];

  it('shows the carried bill as an informational line and month transfers as Real', () => {
    const card = account({
      id: 'card-1',
      name: 'Visa',
      type: 'CREDIT_CARD',
      paymentDueDay: 5,
    });
    const report = MonthlyPlanService.calculate(
      params({
        accounts: [card],
        categories,
        budgets: [budget({ categoryId: 'cat-food', amount: 100 })],
        recurringIncomes: [
          recurringIncome({ amount: 2000, nextDueDate: '2026-01-01' }),
        ],
        transactions: [
          transaction({
            accountId: 'card-1',
            categoryId: 'cat-food',
            type: 'EXPENSE',
            amount: 700,
            date: '2025-12-20T12:00:00.000Z',
          }),
          transaction({
            accountId: 'acc-checking',
            destinationAccountId: 'card-1',
            type: 'TRANSFER',
            amount: 200,
            date: '2025-12-25T12:00:00.000Z',
          }),
          transaction({
            accountId: 'card-1',
            categoryId: 'cat-food',
            type: 'EXPENSE',
            amount: 300,
            date: '2026-01-12T12:00:00.000Z',
          }),
          transaction({
            accountId: 'acc-checking',
            destinationAccountId: 'card-1',
            type: 'TRANSFER',
            amount: 250,
            date: '2026-01-15T12:00:00.000Z',
          }),
        ],
      }),
    );

    const cardLines = report.cardPayments.lines;
    expect(cardLines).toHaveLength(1);
    expect(cardLines[0].key).toBe('card-1');
    expect(cardLines[0].planned).toBe(500);
    expect(cardLines[0].actual).toBe(250);

    const food = report.categoryCommitments.lines.find(
      (l) => l.key === 'cat-food',
    );
    expect(food?.actual).toBe(300);
    expect(report.categoryCommitments.totalActual).toBe(300);

    // The card section never feeds any commitment total or the free amount.
    expect(report.summary.fixedAndBudgeted).toBe(100);
    expect(report.summary.freeForUnforeseen).toBe(2000 - 100);
    expectFreeFormula(report);
  });

  it('shows estimated 0 for a card without a due day and no line for a missing day', () => {
    const noDueDay = MonthlyPlanService.calculate(
      params({
        accounts: [
          account({
            id: 'card-noday',
            name: 'Sin día',
            type: 'CREDIT_CARD',
            paymentDueDay: null,
          }),
        ],
        transactions: [
          transaction({
            accountId: 'card-noday',
            categoryId: 'cat-food',
            type: 'EXPENSE',
            amount: 700,
            date: '2025-12-20T12:00:00.000Z',
          }),
        ],
      }),
    );
    expect(noDueDay.cardPayments.lines).toHaveLength(1);
    expect(noDueDay.cardPayments.lines[0].planned).toBe(0);

    const day31InFebruary = MonthlyPlanService.calculate(
      params({
        year: 2026,
        month: 2,
        accounts: [
          account({
            id: 'card-31',
            name: 'Día 31',
            type: 'CREDIT_CARD',
            paymentDueDay: 31,
          }),
        ],
      }),
    );
    expect(day31InFebruary.cardPayments.lines).toEqual([]);

    const day5InFebruary = MonthlyPlanService.calculate(
      params({
        year: 2026,
        month: 2,
        accounts: [
          account({
            id: 'card-5',
            name: 'Día 5',
            type: 'CREDIT_CARD',
            paymentDueDay: 5,
          }),
        ],
      }),
    );
    expect(day5InFebruary.cardPayments.lines).toHaveLength(1);
  });

  it('floors a credit balance to an estimated bill of 0', () => {
    const report = MonthlyPlanService.calculate(
      params({
        accounts: [
          account({
            id: 'card-1',
            name: 'Visa',
            type: 'CREDIT_CARD',
            paymentDueDay: 5,
          }),
        ],
        transactions: [
          transaction({
            accountId: 'card-1',
            categoryId: 'cat-food',
            type: 'EXPENSE',
            amount: 100,
            date: '2025-12-10T12:00:00.000Z',
          }),
          transaction({
            accountId: 'acc-checking',
            destinationAccountId: 'card-1',
            type: 'TRANSFER',
            amount: 400,
            date: '2025-12-20T12:00:00.000Z',
          }),
        ],
      }),
    );

    expect(report.cardPayments.lines[0].planned).toBe(0);
  });
});

describe('MonthlyPlanService — accrual view (criteria 15, 19, D11)', () => {
  it('keeps every summary field identical with or without the card section (criterion 19)', () => {
    const base = params({
      goals: [
        goal({
          id: 'goal-1',
          targetAmount: 600,
          currentAmount: 0,
          targetDate: '2026-03-15',
        }),
      ],
      loans: [loan({ remainingAmount: 120, dueDate: '2026-01-20' })],
      categories: [category('cat-food', 'Comida')],
      budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
      recurringIncomes: [
        recurringIncome({ amount: 2000, nextDueDate: '2026-01-01' }),
      ],
    });

    const withoutCard = MonthlyPlanService.calculate(base);
    const withCard = MonthlyPlanService.calculate({
      ...base,
      accounts: [
        account({
          id: 'card-1',
          name: 'Visa',
          type: 'CREDIT_CARD',
          paymentDueDay: 5,
        }),
      ],
      transactions: [
        transaction({
          accountId: 'card-1',
          categoryId: 'cat-food',
          type: 'EXPENSE',
          amount: 500,
          date: '2025-12-20T12:00:00.000Z',
        }),
        transaction({
          accountId: 'acc-checking',
          destinationAccountId: 'card-1',
          type: 'TRANSFER',
          amount: 100,
          date: '2025-12-22T12:00:00.000Z',
        }),
      ],
    });

    expect(withCard.cardPayments.lines).toHaveLength(1);
    expect(withoutCard.cardPayments.lines).toHaveLength(0);
    expect(JSON.stringify(withCard.summary)).toBe(
      JSON.stringify(withoutCard.summary),
    );
    expect(withCard.summary.fixedAndBudgeted).toBe(
      withoutCard.summary.fixedAndBudgeted,
    );
    expect(withCard.summary.loanInstallments).toBe(
      withoutCard.summary.loanInstallments,
    );
    expect(withCard.summary.plannedSavings).toBe(
      withoutCard.summary.plannedSavings,
    );
  });

  it('reduces the free amount by 500 in each of two consecutive card-paid months (criterion 19)', () => {
    const categories = [category('cat-food', 'Comida')];
    const cardTransactions = (month: number) => [
      transaction({
        accountId: 'card-1',
        categoryId: 'cat-food',
        type: 'EXPENSE',
        amount: 500,
        date: `2026-0${month}-15T12:00:00.000Z`,
      }),
    ];

    const january = MonthlyPlanService.calculate(
      params({
        year: 2026,
        month: 1,
        categories,
        accounts: [
          account({
            id: 'card-1',
            name: 'Visa',
            type: 'CREDIT_CARD',
            paymentDueDay: 5,
          }),
        ],
        budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
        recurringIncomes: [
          recurringIncome({ amount: 2000, nextDueDate: '2026-01-01' }),
        ],
        transactions: cardTransactions(1),
      }),
    );
    const february = MonthlyPlanService.calculate(
      params({
        year: 2026,
        month: 2,
        categories,
        accounts: [
          account({
            id: 'card-1',
            name: 'Visa',
            type: 'CREDIT_CARD',
            paymentDueDay: 5,
          }),
        ],
        budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
        recurringIncomes: [
          recurringIncome({ amount: 2000, nextDueDate: '2026-01-01' }),
        ],
        transactions: [...cardTransactions(1), ...cardTransactions(2)],
      }),
    );

    expect(january.summary.freeForUnforeseen).toBe(1500);
    expect(february.summary.freeForUnforeseen).toBe(1500);
    expect(january.summary.freeForUnforeseen).not.toBe(1000);
  });

  it('reports a deficit when the free amount is negative (criterion 15)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories: [category('cat-food', 'Comida')],
        budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
      }),
    );

    expect(report.summary.expectedIncome).toBe(0);
    expect(report.summary.freeForUnforeseen).toBe(-500);
    expect(report.summary.isDeficit).toBe(true);
    expectFreeFormula(report);
  });
});

describe('MonthlyPlanService — base currency conversion (criterion 20)', () => {
  it('reports a USD subscription on a PEN base at the PEN rate and sums the rounded lines', () => {
    const report = MonthlyPlanService.calculate(
      params({
        baseCurrency: 'PEN',
        subscriptions: [
          subscription({
            id: 'sub-1',
            name: 'Streaming',
            amount: 100,
            currency: 'USD',
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-05',
          }),
          subscription({
            id: 'sub-2',
            name: 'Música',
            amount: 200,
            currency: 'USD',
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-06',
          }),
        ],
      }),
    );

    expect(report.currency).toBe('PEN');
    const lines = report.categoryCommitments.lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].planned).toBe(1125);
    expect(lines[0].currency).toBe('PEN');
    expect(report.summary.fixedAndBudgeted).toBe(
      round2(lines.reduce((sum, line) => sum + line.planned, 0)),
    );

    const split = MonthlyPlanService.calculate(
      params({
        baseCurrency: 'PEN',
        categories: [category('cat-food', 'Comida')],
        subscriptions: [
          subscription({
            id: 'sub-3',
            name: 'Streaming',
            amount: 100,
            currency: 'USD',
            categoryId: 'cat-food',
            nextDueDate: '2026-01-05',
          }),
        ],
      }),
    );
    expect(split.categoryCommitments.lines[0].planned).toBe(375);
  });
});

describe('MonthlyPlanService — card invariance (criteria 15, 19)', () => {
  it('reports the card reminder without changing any summary field', () => {
    const base = params({
      categories: [category('cat-food', 'Comida')],
      budgets: [budget({ categoryId: 'cat-food', amount: 500 })],
      accountsCurrencyMap: { 'card-1': 'USD', 'acc-checking': 'USD' },
      recurringIncomes: [
        recurringIncome({ amount: 2000, nextDueDate: '2026-01-01' }),
      ],
      goals: [
        goal({
          id: 'goal-1',
          targetAmount: 600,
          currentAmount: 0,
          targetDate: '2026-03-15',
        }),
      ],
      loans: [loan({ remainingAmount: 120, dueDate: '2026-01-20' })],
    });

    const withoutCard = MonthlyPlanService.calculate(base);
    const withCard = MonthlyPlanService.calculate({
      ...base,
      accounts: [
        account({
          id: 'card-1',
          name: 'Visa',
          type: 'CREDIT_CARD',
          paymentDueDay: 5,
        }),
      ],
      transactions: [
        transaction({
          accountId: 'card-1',
          categoryId: 'cat-food',
          type: 'EXPENSE',
          amount: 700,
          date: '2025-12-20T12:00:00.000Z',
        }),
        transaction({
          accountId: 'acc-checking',
          destinationAccountId: 'card-1',
          type: 'TRANSFER',
          amount: 200,
          date: '2025-12-25T12:00:00.000Z',
        }),
        transaction({
          accountId: 'card-1',
          categoryId: 'cat-food',
          type: 'EXPENSE',
          amount: 300,
          date: '2026-01-12T12:00:00.000Z',
        }),
        transaction({
          accountId: 'acc-checking',
          destinationAccountId: 'card-1',
          type: 'TRANSFER',
          amount: 120,
          date: '2026-01-15T12:00:00.000Z',
        }),
      ],
    });

    const cardLine = withCard.cardPayments.lines[0];
    expect(withCard.cardPayments.lines).toHaveLength(1);
    expect(cardLine.planned).toBe(500);
    expect(cardLine.actual).toBe(120);
    expect(withCard.summary).toEqual(withoutCard.summary);
    expectFreeFormula(withCard);
    expectFreeFormula(withoutCard);
  });
});

describe('MonthlyPlanService — live exchange rates', () => {
  const liveRates = { USD: 1, PEN: 3.4, VES: 39.5 };
  const liveConvertFn = (amount: number, from: string, to: SupportedCurrency) =>
    CurrencyConverter.convert(amount, from, to, liveRates);

  it('converts a rate-less actual income row with the supplied rate table, not the defaults', () => {
    const report = MonthlyPlanService.calculate(
      params({
        year: 2026,
        month: 1,
        baseCurrency: 'USD',
        accountsCurrencyMap: { 'acc-pen': 'PEN' },
        convertFn: liveConvertFn,
        exchangeRates: liveRates,
        recurringIncomes: [
          recurringIncome({
            id: 'ri-1',
            amount: 340,
            currency: 'PEN',
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-05',
          }),
        ],
        transactions: [
          transaction({
            id: 'tx-income',
            accountId: 'acc-pen',
            type: 'INCOME',
            amount: 340,
            recurringIncomeId: 'ri-1',
            date: '2026-01-10T12:00:00.000Z',
          }),
        ],
      }),
    );

    // 340 PEN / 3.40 = 100 USD; the hardcoded 3.75 default would give 90.67.
    const line = report.expectedIncome.lines[0];
    expect(line.planned).toBe(100);
    expect(line.actual).toBe(100);
    expect(report.summary.actualIncome).toBe(100);
  });

  it('converts a stored-rate expense row with the supplied rate table, not the defaults', () => {
    const report = MonthlyPlanService.calculate(
      params({
        year: 2026,
        month: 1,
        baseCurrency: 'PEN',
        accountsCurrencyMap: { 'acc-ves': 'VES' },
        convertFn: liveConvertFn,
        exchangeRates: liveRates,
        categories: [category('cat-food', 'Comida')],
        budgets: [
          budget({
            categoryId: 'cat-food',
            amount: 400,
            currency: 'PEN',
          }),
        ],
        transactions: [
          transaction({
            id: 'tx-food',
            accountId: 'acc-ves',
            categoryId: 'cat-food',
            type: 'EXPENSE',
            amount: 400,
            exchangeRate: 4,
            date: '2026-01-12T12:00:00.000Z',
          }),
        ],
      }),
    );

    // 400 VES / 4 = 100 USD * 3.40 = 340 PEN; the hardcoded 3.75 default gives 375.
    const line = report.categoryCommitments.lines[0];
    expect(line.planned).toBe(400);
    expect(line.actual).toBe(340);
    expect(report.summary.fixedAndBudgeted).toBe(400);
  });
});


describe('MonthlyPlanService — shared template share (D13, AC45–AC49)', () => {
  function sharedTemplate(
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
      nextDueDate: '2026-01-05',
      isActive: true,
      splitMethod: 'EQUAL',
      payerUserId: 'u1',
      createdAt: '',
      updatedAt: '',
      participants: [
        { userId: 'u1', splitValue: null, categoryId: 'cat-rent' },
        { userId: 'u2', splitValue: null, categoryId: null },
        { userId: 'u3', splitValue: null, categoryId: null },
      ],
      ...overrides,
    };
  }

  function sharedBill(overrides: Partial<SharedBill> = {}): SharedBill {
    return {
      id: 'b-rent',
      householdId: 'h-1',
      templateId: 't-rent',
      createdById: 'u1',
      payerUserId: 'u1',
      name: 'Alquiler',
      amount: 1200,
      currency: 'USD',
      splitMethod: 'EQUAL',
      periodKey: '2026-01',
      status: 'OPEN',
      createdAt: '',
      updatedAt: '',
      shares: [
        {
          id: 'sh-u1',
          billId: 'b-rent',
          userId: 'u1',
          amount: 400,
          amountSettled: 400,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'sh-u2',
          billId: 'b-rent',
          userId: 'u2',
          amount: 400,
          amountSettled: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'sh-u3',
          billId: 'b-rent',
          userId: 'u3',
          amount: 400,
          amountSettled: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      settlements: [],
      ...overrides,
    };
  }

  it('lands the session user planned share in their own participant category (AC45, D21)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories: [category('cat-rent', 'Alquiler')],
        sharedTemplates: [sharedTemplate()],
        userId: 'u1',
      }),
    );

    const line = report.categoryCommitments.lines[0];
    expect(line.key).toBe('cat-rent');
    expect(line.label).toBe('Alquiler');
    expect(line.planned).toBe(300);
    expect(report.summary.fixedAndBudgeted).toBe(300);
  });

  it('falls into Sin categoría when the participant categoryId is null (AC45)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories: [category('cat-rent', 'Alquiler')],
        sharedTemplates: [
          sharedTemplate({
            participants: [
              { userId: 'u1', splitValue: null, categoryId: null },
              { userId: 'u2', splitValue: null, categoryId: null },
              { userId: 'u3', splitValue: null, categoryId: null },
            ],
          }),
        ],
        userId: 'u1',
      }),
    );

    const line = report.categoryCommitments.lines.find(
      (row) => row.key === '__uncategorized__',
    );
    expect(line?.label).toBe('Sin categoría');
    expect(line?.planned).toBe(300);
  });

  it('uses planned = max(budget, subscriptions due, shared share due) exactly once (AC46, AC49)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories: [category('cat-rent', 'Alquiler')],
        budgets: [budget({ categoryId: 'cat-rent', amount: 800 })],
        subscriptions: [
          subscription({
            categoryId: 'cat-rent',
            amount: 700,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-05',
          }),
        ],
        recurringIncomes: [
          recurringIncome({
            amount: 2000,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-01',
          }),
        ],
        sharedTemplates: [
          sharedTemplate({ estimatedAmount: 2700 }),
        ],
        userId: 'u1',
      }),
    );

    const line = report.categoryCommitments.lines[0];
    expect(line.key).toBe('cat-rent');
    expect(line.planned).toBe(900);
    expect(line.warning).toBe('SHARED_SHARES_EXCEED_BUDGET');
    expect(report.categoryCommitments.lines).toHaveLength(1);
    expect(report.summary.fixedAndBudgeted).toBe(900);
    expect(report.summary.freeForUnforeseen).toBe(1100);
    expectFreeFormula(report);
  });

  it('keeps the bigger budget or subscription floor when shared shares are lower (AC49)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories: [category('cat-rent', 'Alquiler')],
        budgets: [budget({ categoryId: 'cat-rent', amount: 800 })],
        subscriptions: [
          subscription({
            categoryId: 'cat-rent',
            amount: 700,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-05',
          }),
        ],
        sharedTemplates: [sharedTemplate({ estimatedAmount: 900 })],
        userId: 'u1',
      }),
    );
    expect(report.categoryCommitments.lines[0].planned).toBe(800);
    expect(report.summary.fixedAndBudgeted).toBe(800);
  });

  it('replaces a template estimate with the confirmed bill share when it exists (D13)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories: [category('cat-rent', 'Alquiler')],
        sharedTemplates: [sharedTemplate({ estimatedAmount: 2700 })],
        sharedBills: [sharedBill()],
        userId: 'u1',
      }),
    );
    // Confirmed bill share 400 replaces the 900 template estimate in the plan.
    expect(report.categoryCommitments.lines[0].planned).toBe(400);
  });

  it('nets category actual as EXPENSE minus REIMBURSEMENT and counts debtor settlement expenses (AC47)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        categories: [
          category('cat-rent', 'Alquiler'),
          category('cat-food', 'Comida'),
        ],
        budgets: [
          budget({ categoryId: 'cat-rent', amount: 500 }),
          budget({ categoryId: 'cat-food', amount: 100 }),
        ],
        transactions: [
          transaction({
            id: 'tx-exp',
            categoryId: 'cat-rent',
            type: 'EXPENSE',
            amount: 1000,
            date: '2026-01-10T12:00:00.000Z',
          }),
          transaction({
            id: 'tx-reimb',
            categoryId: 'cat-rent',
            type: 'REIMBURSEMENT',
            amount: 250,
            date: '2026-01-11T12:00:00.000Z',
          }),
          transaction({
            id: 'tx-debtor',
            categoryId: 'cat-food',
            type: 'EXPENSE',
            amount: 200,
            date: '2026-01-12T12:00:00.000Z',
          }),
        ],
      }),
    );

    const rent = report.categoryCommitments.lines.find(
      (line) => line.key === 'cat-rent',
    );
    const food = report.categoryCommitments.lines.find(
      (line) => line.key === 'cat-food',
    );
    expect(rent?.actual).toBe(750);
    expect(rent?.deviation).toBe(250);
    expect(food?.actual).toBe(200);
    expect(report.categoryCommitments.totalActual).toBe(950);
  });

  it('nets an uncategorized reimbursement and never counts it as income (AC47)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        transactions: [
          transaction({
            id: 'tx-exp-uncat',
            categoryId: null,
            type: 'EXPENSE',
            amount: 100,
            date: '2026-01-10T12:00:00.000Z',
          }),
          transaction({
            id: 'tx-reimb-uncat',
            categoryId: null,
            type: 'REIMBURSEMENT',
            amount: 40,
            date: '2026-01-11T12:00:00.000Z',
          }),
        ],
      }),
    );
    const uncategorized = report.categoryCommitments.lines.find(
      (line) => line.key === '__uncategorized__',
    );
    expect(uncategorized?.actual).toBe(60);
    expect(report.summary.actualIncome).toBe(0);
  });

  it('converts a USD shared share to a PEN base through CurrencyConverter (AC48)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        baseCurrency: 'PEN',
        categories: [category('cat-rent', 'Alquiler')],
        sharedTemplates: [sharedTemplate()],
        userId: 'u1',
      }),
    );
    // 300 USD * 3.75 = 1125 PEN.
    expect(report.categoryCommitments.lines[0].planned).toBe(1125);
  });

  it('matches the transcribed parity fixture values shared with Guilliman (AC46–AC49)', () => {
    const report = MonthlyPlanService.calculate(
      params({
        year: 2026,
        month: 1,
        timezone: 'UTC',
        baseCurrency: 'USD',
        categories: [category('cat-rent', 'Alquiler')],
        budgets: [budget({ categoryId: 'cat-rent', amount: 800 })],
        subscriptions: [
          subscription({
            categoryId: 'cat-rent',
            amount: 700,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-05',
          }),
        ],
        recurringIncomes: [
          recurringIncome({
            amount: 2000,
            frequency: 'MONTHLY',
            nextDueDate: '2026-01-01',
          }),
        ],
        sharedTemplates: [sharedTemplate({ estimatedAmount: 2700 })],
        transactions: [
          transaction({
            categoryId: 'cat-rent',
            type: 'EXPENSE',
            amount: 1000,
            date: '2026-01-10T12:00:00.000Z',
          }),
          transaction({
            categoryId: 'cat-rent',
            type: 'REIMBURSEMENT',
            amount: 250,
            date: '2026-01-11T12:00:00.000Z',
          }),
        ],
        userId: 'u1',
      }),
    );

    expect(report.summary).toEqual({
      expectedIncome: 2000,
      actualIncome: 0,
      fixedAndBudgeted: 900,
      loanInstallments: 0,
      plannedSavings: 0,
      freeForUnforeseen: 1100,
      isDeficit: false,
    });
    expect(report.categoryCommitments.lines[0]).toMatchObject({
      key: 'cat-rent',
      label: 'Alquiler',
      planned: 900,
      actual: 750,
      deviation: -150,
      warning: 'SHARED_SHARES_EXCEED_BUDGET',
    });

    const split = MonthlyPlanService.calculate(
      params({
        year: 2026,
        month: 1,
        timezone: 'UTC',
        baseCurrency: 'USD',
        categories: [category('cat-rent', 'Alquiler')],
        sharedTemplates: [sharedTemplate()],
        userId: 'u1',
      }),
    );
    expect(split.categoryCommitments.lines[0]).toMatchObject({
      key: 'cat-rent',
      planned: 300,
      actual: 0,
    });
  });
});
