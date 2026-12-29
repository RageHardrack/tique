import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiClient } from '../../infrastructure/api/api-client';
import { useTransactionStore } from './transactions';
import type { Transaction } from '../../core/entities/Transaction';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

function tx(
  id: string,
  type: Transaction['type'],
  amount: number,
): Transaction {
  return {
    id,
    userId: 'u1',
    accountId: 'a1',
    categoryId: 'c1',
    amount,
    type,
    date: '2026-09-01',
    createdAt: '',
    updatedAt: '',
  };
}

describe('useTransactionStore REIMBURSEMENT totals', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('excludes REIMBURSEMENT from income and nets it from expenses', async () => {
    vi.mocked(ApiClient.get).mockResolvedValueOnce([
      tx('t-income', 'INCOME', 1000),
      tx('t-expense', 'EXPENSE', 300),
      tx('t-reimb', 'REIMBURSEMENT', 120),
    ] as never);

    const store = useTransactionStore();
    await store.fetchTransactions('u1');

    expect(store.totalIncome).toBe(1000);
    expect(store.totalExpenses).toBe(180);
  });
});
