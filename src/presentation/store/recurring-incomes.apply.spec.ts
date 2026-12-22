import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from './auth';
import { useRecurringIncomeStore } from './recurring-incomes';
import { RecurringIncomeApiClient } from '../../infrastructure/api/RecurringIncomeApiClient';

vi.mock('../../infrastructure/api/RecurringIncomeApiClient', () => ({
  RecurringIncomeApiClient: {
    getAll: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    receive: vi.fn(),
    remove: vi.fn(),
    applyTaxCategory: vi.fn(),
  },
}));

describe('recurring-income store — apply tax category', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    const auth = useAuthStore();
    auth.accessToken = 'token-1';
  });

  it('calls the apply endpoint and returns the updated counter', async () => {
    vi.mocked(RecurringIncomeApiClient.applyTaxCategory).mockResolvedValueOnce({
      updated: 2,
    });

    const store = useRecurringIncomeStore();
    const result = await store.applyTaxCategory('ri-1');

    expect(RecurringIncomeApiClient.applyTaxCategory).toHaveBeenCalledWith(
      'ri-1',
      'token-1',
    );
    expect(result).toEqual({ updated: 2 });
  });

  it('records and rethrows the API error when applying fails', async () => {
    vi.mocked(RecurringIncomeApiClient.applyTaxCategory).mockRejectedValueOnce(
      new Error('Recurring income not found'),
    );

    const store = useRecurringIncomeStore();

    await expect(store.applyTaxCategory('ri-1')).rejects.toThrow(
      'Recurring income not found',
    );
    expect(store.error).toBe('Recurring income not found');
  });
});
