import { describe, expect, it } from 'vitest';

import type { Category } from '../entities/Category';
import type { TaxHistoryPayment } from '../entities/Tax';
import type { Transaction } from '../entities/Transaction';
import { SunatHistoryService } from './SunatHistoryService';

function category(overrides: Partial<Category> = {}): Category {
  return {
    id: 'cat-root',
    userId: 'u1',
    name: 'SUNAT',
    type: 'EXPENSE',
    parentId: null,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function tx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    userId: 'u1',
    accountId: 'acc-1',
    recurringIncomeId: 'ri-1',
    amount: 100,
    type: 'INCOME',
    date: '2026-06-01T15:00:00.000Z',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function payment(
  overrides: Partial<TaxHistoryPayment> = {},
): TaxHistoryPayment {
  return {
    id: 'p-1',
    date: '2026-11-20T15:00:00.000Z',
    amountPen: 100,
    note: null,
    concept: null,
    period: null,
    assignedBy: 'DATE',
    ...overrides,
  };
}

describe('SunatHistoryService', () => {
  it('maps the obligation status labels', () => {
    expect(SunatHistoryService.statusLabel('DECLARED')).toBe('Declarado');
    expect(SunatHistoryService.statusLabel('PENDING')).toBe('Pendiente');
    expect(SunatHistoryService.statusLabel('NOT_REQUIRED')).toBe(
      'No requerido',
    );
  });

  it('maps the payment concept labels', () => {
    expect(SunatHistoryService.conceptLabel('FOURTH_CATEGORY_ADVANCE')).toBe(
      'Pago a cuenta 4ta',
    );
    expect(SunatHistoryService.conceptLabel('ANNUAL_REGULARIZATION')).toBe(
      'Regularización anual 709',
    );
    expect(SunatHistoryService.conceptLabel('FINE')).toBe('Multa');
    expect(SunatHistoryService.conceptLabel('OTHER')).toBe('Otro');
    expect(SunatHistoryService.conceptLabel(null)).toBe('Sin clasificar');
  });

  it('resolves the period of a payment, falling back to its Lima month', () => {
    expect(
      SunatHistoryService.periodForMonth(
        payment({ period: '2026-11', assignedBy: 'PERIOD' }),
      ),
    ).toBe('2026-11');
    expect(
      SunatHistoryService.periodForMonth(
        payment({ date: '2026-11-20T15:00:00.000Z', period: null }),
      ),
    ).toBe('2026-11');
    // 02:00Z on December 1st is still November 30th in Lima.
    expect(
      SunatHistoryService.periodForMonth(
        payment({ date: '2026-12-01T02:00:00.000Z', period: null }),
      ),
    ).toBe('2026-11');
  });

  it('derives the recurring income regime from the category', () => {
    expect(
      SunatHistoryService.regimeForCategory(
        category({ taxCategory: 'FOURTH_CATEGORY_INCOME' }),
      ),
    ).toBe('FOURTH_CATEGORY_INCOME');
    expect(
      SunatHistoryService.regimeForCategory(
        category({ taxCategory: 'FIFTH_CATEGORY_INCOME' }),
      ),
    ).toBe('FIFTH_CATEGORY_INCOME');
    expect(
      SunatHistoryService.regimeForCategory(
        category({ taxCategory: 'DEDUCTIBLE_EXPENSE_3UIT' }),
      ),
    ).toBe('NONE');
    expect(
      SunatHistoryService.regimeForCategory(category({ taxCategory: 'NONE' })),
    ).toBe('NONE');
    expect(SunatHistoryService.regimeForCategory(null)).toBe('NONE');
    expect(SunatHistoryService.regimeForCategory(undefined)).toBe('NONE');
  });

  it('counts linked INCOME receipts inside the Lima fiscal year', () => {
    const transactions: Transaction[] = [
      tx({ id: 'in-2026', date: '2026-06-01T15:00:00.000Z' }),
      // 22:00 Dec 31 2026 in Lima -> still fiscal year 2026.
      tx({ id: 'boundary-2026', date: '2027-01-01T03:00:00.000Z' }),
      // 21:00 Dec 31 2025 in Lima -> fiscal year 2025.
      tx({ id: 'boundary-2025', date: '2026-01-01T02:00:00.000Z' }),
      tx({
        id: 'other-income',
        date: '2026-06-01T15:00:00.000Z',
        recurringIncomeId: 'ri-2',
      }),
      tx({
        id: 'expense',
        date: '2026-06-01T15:00:00.000Z',
        type: 'EXPENSE',
      }),
      tx({
        id: 'unlinked',
        date: '2026-06-01T15:00:00.000Z',
        recurringIncomeId: null,
      }),
    ];

    expect(
      SunatHistoryService.countLinkedReceiptsInYear({
        transactions,
        recurringIncomeId: 'ri-1',
        year: 2026,
      }),
    ).toBe(2);
    expect(
      SunatHistoryService.countLinkedReceiptsInYear({
        transactions,
        recurringIncomeId: 'ri-1',
        year: 2025,
      }),
    ).toBe(1);
  });

  it('ignores REIMBURSEMENT rows when counting linked receipts', () => {
    const transactions = [
      tx({
        id: 'tx-income',
        type: 'INCOME',
        recurringIncomeId: 'ri-1',
      }),
      tx({
        id: 'tx-reimb',
        type: 'REIMBURSEMENT',
        recurringIncomeId: 'ri-1',
        settlementId: 'st-1',
      }),
    ];

    expect(
      SunatHistoryService.countLinkedReceiptsInYear({
        transactions,
        recurringIncomeId: 'ri-1',
        year: 2026,
      }),
    ).toBe(1);
  });

  it('checks a category subtree recursively with a cycle guard', () => {
    const categories: Category[] = [
      category({ id: 'root' }),
      category({ id: 'child', parentId: 'root' }),
      category({ id: 'grandchild', parentId: 'child' }),
      category({ id: 'other' }),
      category({ id: 'cycle-a', parentId: 'cycle-b' }),
      category({ id: 'cycle-b', parentId: 'cycle-a' }),
    ];

    expect(
      SunatHistoryService.isInCategoryTree({
        categoryId: 'root',
        rootCategoryId: 'root',
        categories,
      }),
    ).toBe(true);
    expect(
      SunatHistoryService.isInCategoryTree({
        categoryId: 'child',
        rootCategoryId: 'root',
        categories,
      }),
    ).toBe(true);
    expect(
      SunatHistoryService.isInCategoryTree({
        categoryId: 'grandchild',
        rootCategoryId: 'root',
        categories,
      }),
    ).toBe(true);
    expect(
      SunatHistoryService.isInCategoryTree({
        categoryId: 'other',
        rootCategoryId: 'root',
        categories,
      }),
    ).toBe(false);
    expect(
      SunatHistoryService.isInCategoryTree({
        categoryId: 'root',
        rootCategoryId: null,
        categories,
      }),
    ).toBe(false);
    expect(
      SunatHistoryService.isInCategoryTree({
        categoryId: null,
        rootCategoryId: 'root',
        categories,
      }),
    ).toBe(false);
    expect(
      SunatHistoryService.isInCategoryTree({
        categoryId: 'other',
        rootCategoryId: 'cycle-a',
        categories,
      }),
    ).toBe(false);
  });
});
