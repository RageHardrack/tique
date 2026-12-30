import { describe, expect, it } from 'vitest';

import type { Account } from '../entities/Account';
import type { Category } from '../entities/Category';
import type { Transaction } from '../entities/Transaction';
import { TransactionFilterService } from './TransactionFilterService';

describe('TransactionFilterService', () => {
  const accounts: Account[] = [
    {
      id: 'acc-1',
      userId: 'user-1',
      name: 'BCP Principal',
      type: 'CHECKING',
      balance: 1000,
      currency: 'PEN',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'acc-2',
      userId: 'user-1',
      name: 'Interbank USD',
      type: 'SAVINGS',
      balance: 500,
      currency: 'USD',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const categories: Category[] = [
    {
      id: 'cat-1',
      userId: 'user-1',
      name: 'Supermercado',
      type: 'EXPENSE',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'cat-2',
      userId: 'user-1',
      name: 'Salario',
      type: 'INCOME',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx-1',
      userId: 'user-1',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      amount: 150,
      type: 'EXPENSE',
      date: new Date().toISOString(),
      note: 'Compras Wong',
      createdAt: '2026-08-24',
      updatedAt: '2026-08-24',
    },
    {
      id: 'tx-2',
      userId: 'user-1',
      accountId: 'acc-2',
      categoryId: 'cat-2',
      amount: 3000,
      type: 'INCOME',
      date: new Date().toISOString(),
      note: 'Pago nómina',
      createdAt: '2026-08-24',
      updatedAt: '2026-08-24',
    },
    {
      id: 'tx-3',
      userId: 'user-1',
      accountId: 'acc-1',
      destinationAccountId: 'acc-2',
      amount: 200,
      type: 'TRANSFER',
      date: '2025-01-15T10:00:00Z',
      note: 'Ahorro',
      createdAt: '2025-01-15',
      updatedAt: '2025-01-15',
    },
  ];

  it('should filter by transaction type', () => {
    const expenses = TransactionFilterService.filter(
      transactions,
      { type: 'EXPENSE' },
      accounts,
      categories,
    );
    expect(expenses.length).toBe(1);
    expect(expenses[0].id).toBe('tx-1');
  });

  it('should filter by text search in note, category name or account name', () => {
    const searchNote = TransactionFilterService.filter(
      transactions,
      { searchTerm: 'wong' },
      accounts,
      categories,
    );
    expect(searchNote.length).toBe(1);
    expect(searchNote[0].id).toBe('tx-1');

    const searchCat = TransactionFilterService.filter(
      transactions,
      { searchTerm: 'Salario' },
      accounts,
      categories,
    );
    expect(searchCat.length).toBe(1);
    expect(searchCat[0].id).toBe('tx-2');

    const searchAccount = TransactionFilterService.filter(
      transactions,
      { searchTerm: 'Interbank' },
      accounts,
      categories,
    );
    expect(searchAccount.length).toBe(2); // tx-2 (source) and tx-3 (destination)
  });

  it('should filter by specific account and category', () => {
    const byAccount = TransactionFilterService.filter(
      transactions,
      { accountId: 'acc-2' },
      accounts,
      categories,
    );
    expect(byAccount.length).toBe(2);

    const byCategory = TransactionFilterService.filter(
      transactions,
      { categoryId: 'cat-1' },
      accounts,
      categories,
    );
    expect(byCategory.length).toBe(1);
  });

  it('should filter by THIS_MONTH date preset', () => {
    const thisMonth = TransactionFilterService.filter(
      transactions,
      { datePreset: 'THIS_MONTH' },
      accounts,
      categories,
    );
    expect(thisMonth.length).toBe(2);
  });

  it('should filter by uncategorized transactions when categoryId is UNCATEGORIZED', () => {
    const uncategorized = TransactionFilterService.filter(
      transactions,
      { categoryId: 'UNCATEGORIZED' },
      accounts,
      categories,
    );
    expect(uncategorized.length).toBe(1);
    expect(uncategorized[0].id).toBe('tx-3');
  });

  it('should match uncategorized transactions when searching for "sin categoría" or "general"', () => {
    const searchSinCat = TransactionFilterService.filter(
      transactions,
      { searchTerm: 'sin categoría' },
      accounts,
      categories,
    );
    expect(searchSinCat.some((tx) => tx.id === 'tx-3')).toBe(true);

    const searchGeneral = TransactionFilterService.filter(
      transactions,
      { searchTerm: 'general' },
      accounts,
      categories,
    );
    expect(searchGeneral.some((tx) => tx.id === 'tx-3')).toBe(true);
  });

  describe('date presets in the session user zone (S1)', () => {
    const row = (
      id: string,
      date: string,
      type: 'INCOME' | 'EXPENSE' = 'EXPENSE',
    ): Transaction => ({
      id,
      userId: 'user-1',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      amount: 10,
      type,
      date,
      note: id,
      createdAt: date,
      updatedAt: date,
    });

    // 2026-12-01T04:30Z is November 30 at 23:30 in Lima and December 1 at
    // 00:30 in Caracas.
    const now = new Date('2026-12-01T04:30:00.000Z');
    const rows: Transaction[] = [
      row('nov-15', '2026-11-15T12:00:00.000Z'),
      // October 31 at 23:30 in Lima, November 1 at 00:30 in Caracas.
      row('boundary', '2026-11-01T04:30:00.000Z'),
      row('oct-15', '2026-10-15T12:00:00.000Z'),
    ];

    const idsFor = (
      datePreset: 'THIS_MONTH' | 'LAST_MONTH' | 'LAST_30_DAYS',
      timezone: string | null,
    ) =>
      TransactionFilterService.filter(
        rows,
        { datePreset },
        accounts,
        categories,
        { timezone, now },
      ).map((tx) => tx.id);

    it('selects this month and last month in the user zone', () => {
      expect(idsFor('THIS_MONTH', 'America/Lima')).toEqual(['nov-15']);
      expect(idsFor('LAST_MONTH', 'America/Lima')).toEqual([
        'boundary',
        'oct-15',
      ]);
      expect(idsFor('THIS_MONTH', 'America/Caracas')).toEqual([]);
      expect(idsFor('LAST_MONTH', 'America/Caracas')).toEqual([
        'nov-15',
        'boundary',
      ]);
      expect(idsFor('THIS_MONTH', null)).toEqual([]);
      expect(idsFor('LAST_MONTH', null)).toEqual(['nov-15', 'boundary']);
    });

    it('counts the last 30 days from the user local day', () => {
      // 2026-11-01T04:30Z is October 31 in Lima, so day 1 of October is
      // exactly 30 days back; in Caracas it is already November 1.
      const thirtyDayNow = new Date('2026-11-01T04:30:00.000Z');
      const rowsForWindow: Transaction[] = [
        row('sep-30', '2026-09-30T12:00:00.000Z'),
        row('oct-01', '2026-10-01T12:00:00.000Z'),
      ];

      expect(
        TransactionFilterService.filter(
          rowsForWindow,
          { datePreset: 'LAST_30_DAYS' },
          accounts,
          categories,
          { timezone: 'America/Lima', now: thirtyDayNow },
        ).map((tx) => tx.id),
      ).toEqual(['oct-01']);

      expect(
        TransactionFilterService.filter(
          rowsForWindow,
          { datePreset: 'LAST_30_DAYS' },
          accounts,
          categories,
          { timezone: 'America/Caracas', now: thirtyDayNow },
        ).map((tx) => tx.id),
      ).toEqual([]);
    });

    it('compares a custom day range by the user zone day', () => {
      const rowsForRange: Transaction[] = [
        row('midday', '2026-10-15T12:00:00.000Z'),
        row('next-day', '2026-10-16T02:00:00.000Z'),
      ];
      const criteria = { startDate: '2026-10-15', endDate: '2026-10-15' };
      const idsInRange = (timezone: string | null) =>
        TransactionFilterService.filter(
          rowsForRange,
          criteria,
          accounts,
          categories,
          { timezone, now },
        ).map((tx) => tx.id);

      expect(idsInRange('UTC')).toEqual(['midday']);
      // 2026-10-16T02:00Z is still October 15 in Lima and Caracas.
      expect(idsInRange('America/Lima')).toEqual(['midday', 'next-day']);
      expect(idsInRange('America/Caracas')).toEqual(['midday', 'next-day']);
    });
  });
});
