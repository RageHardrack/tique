import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from './auth';
import { useRecurringIncomeStore } from './recurring-incomes';
import type { RecurringIncome } from '../../core/entities/RecurringIncome';
import { RecurringIncomeApiClient } from '../../infrastructure/api/RecurringIncomeApiClient';

vi.mock('../../infrastructure/api/RecurringIncomeApiClient', () => ({
  RecurringIncomeApiClient: {
    getAll: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    receive: vi.fn(),
    remove: vi.fn(),
  },
}));

function makeIncome(overrides: Partial<RecurringIncome> = {}): RecurringIncome {
  return {
    id: 'ri-1',
    userId: 'user-1',
    accountId: 'acc-1',
    categoryId: null,
    name: 'Sueldo',
    amount: 1000,
    isEstimated: false,
    currency: 'USD',
    frequency: 'MONTHLY',
    customIntervalDays: null,
    nextDueDate: '2026-12-01',
    isActive: true,
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...overrides,
  };
}

describe('useRecurringIncomeStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    const auth = useAuthStore();
    auth.accessToken = 'token-1';
  });

  it('fetches recurring incomes with the session token and sorts them by due date', async () => {
    vi.mocked(RecurringIncomeApiClient.getAll).mockResolvedValueOnce([
      makeIncome({ id: 'ri-late', nextDueDate: '2027-02-01' }),
      makeIncome({ id: 'ri-soon', nextDueDate: '2026-12-01' }),
    ]);

    const store = useRecurringIncomeStore();
    await store.fetchRecurringIncomes();

    expect(RecurringIncomeApiClient.getAll).toHaveBeenCalledWith('token-1');
    expect(store.recurringIncomes.map((r) => r.id)).toEqual([
      'ri-soon',
      'ri-late',
    ]);
    expect(store.error).toBeNull();
    expect(store.isLoading).toBe(false);
  });

  it('keeps the list unchanged and records the error when the fetch fails', async () => {
    vi.mocked(RecurringIncomeApiClient.getAll).mockRejectedValueOnce(
      new Error('Guilliman caído'),
    );

    const store = useRecurringIncomeStore();
    store.recurringIncomes = [makeIncome()];
    await store.fetchRecurringIncomes();

    expect(store.recurringIncomes).toHaveLength(1);
    expect(store.error).toBe('Guilliman caído');
  });

  it('creates a recurring income, appends it and re-sorts by due date', async () => {
    const created = makeIncome({ id: 'ri-new', nextDueDate: '2026-11-15' });
    vi.mocked(RecurringIncomeApiClient.create).mockResolvedValueOnce(created);

    const store = useRecurringIncomeStore();
    store.recurringIncomes = [
      makeIncome({ id: 'ri-1', nextDueDate: '2026-12-01' }),
    ];

    const payload = {
      accountId: 'acc-1',
      name: 'Sueldo',
      amount: 1000,
      isEstimated: false,
      currency: 'USD',
      frequency: 'MONTHLY' as const,
      nextDueDate: '2026-11-15',
    };

    const result = await store.createRecurringIncome(payload);

    expect(RecurringIncomeApiClient.create).toHaveBeenCalledWith(
      payload,
      'token-1',
    );
    expect(result).toEqual(created);
    expect(store.recurringIncomes.map((r) => r.id)).toEqual(['ri-new', 'ri-1']);
  });

  it('rethrows and records the error when creating fails', async () => {
    vi.mocked(RecurringIncomeApiClient.create).mockRejectedValueOnce(
      new Error('Referenced category must be an income category'),
    );

    const store = useRecurringIncomeStore();

    await expect(
      store.createRecurringIncome({
        accountId: 'acc-1',
        name: 'Sueldo',
        amount: 1000,
        isEstimated: false,
        currency: 'USD',
        frequency: 'MONTHLY',
        nextDueDate: '2026-12-01',
      }),
    ).rejects.toThrow('Referenced category must be an income category');

    expect(store.error).toBe('Referenced category must be an income category');
    expect(store.recurringIncomes).toHaveLength(0);
  });

  it('updates a recurring income in place', async () => {
    const updated = makeIncome({ id: 'ri-1', amount: 1200, isEstimated: true });
    vi.mocked(RecurringIncomeApiClient.update).mockResolvedValueOnce(updated);

    const store = useRecurringIncomeStore();
    store.recurringIncomes = [makeIncome({ id: 'ri-1' })];

    await store.updateRecurringIncome('ri-1', {
      amount: 1200,
      isEstimated: true,
    });

    expect(RecurringIncomeApiClient.update).toHaveBeenCalledWith(
      'ri-1',
      { amount: 1200, isEstimated: true },
      'token-1',
    );
    expect(store.recurringIncomes[0]).toEqual(updated);
  });

  it('receives a recurring income and replaces the row with the advanced one', async () => {
    const advanced = makeIncome({ id: 'ri-1', nextDueDate: '2027-01-01' });
    vi.mocked(RecurringIncomeApiClient.receive).mockResolvedValueOnce({
      transactionId: 'tx-99',
      recurringIncome: advanced,
    });

    const store = useRecurringIncomeStore();
    store.recurringIncomes = [
      makeIncome({ id: 'ri-1', nextDueDate: '2026-12-01' }),
    ];

    const result = await store.receiveRecurringIncome('ri-1', {
      receiptDate: '2026-12-01T12:00:00.000Z',
      receivedAmount: 1000,
    });

    expect(RecurringIncomeApiClient.receive).toHaveBeenCalledWith(
      'ri-1',
      { receiptDate: '2026-12-01T12:00:00.000Z', receivedAmount: 1000 },
      'token-1',
    );
    expect(result.transactionId).toBe('tx-99');
    expect(store.recurringIncomes[0].nextDueDate).toBe('2027-01-01');
  });

  it('deletes a recurring income and removes it from the list', async () => {
    vi.mocked(RecurringIncomeApiClient.remove).mockResolvedValueOnce(undefined);

    const store = useRecurringIncomeStore();
    store.recurringIncomes = [
      makeIncome({ id: 'ri-1' }),
      makeIncome({ id: 'ri-2' }),
    ];

    await store.deleteRecurringIncome('ri-1');

    expect(RecurringIncomeApiClient.remove).toHaveBeenCalledWith(
      'ri-1',
      'token-1',
    );
    expect(store.recurringIncomes.map((r) => r.id)).toEqual(['ri-2']);
  });
});
