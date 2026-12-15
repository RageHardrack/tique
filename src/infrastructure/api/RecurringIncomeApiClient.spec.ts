import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiClient } from './api-client';
import { RecurringIncomeApiClient } from './RecurringIncomeApiClient';

vi.mock('./api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('RecurringIncomeApiClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists the token user recurring incomes', async () => {
    vi.mocked(ApiClient.get).mockResolvedValueOnce([] as never);

    await RecurringIncomeApiClient.getAll('token-1');

    expect(ApiClient.get).toHaveBeenCalledWith('/recurring-incomes', 'token-1');
  });

  it('reads one recurring income by id', async () => {
    vi.mocked(ApiClient.get).mockResolvedValueOnce({} as never);

    await RecurringIncomeApiClient.getById('ri-1', 'token-1');

    expect(ApiClient.get).toHaveBeenCalledWith(
      '/recurring-incomes/ri-1',
      'token-1',
    );
  });

  it('creates a recurring income', async () => {
    vi.mocked(ApiClient.post).mockResolvedValueOnce({} as never);
    const payload = {
      accountId: 'acc-1',
      name: 'Sueldo',
      amount: 1000,
      isEstimated: false,
      currency: 'USD',
      frequency: 'MONTHLY' as const,
      nextDueDate: '2026-12-01',
    };

    await RecurringIncomeApiClient.create(payload, 'token-1');

    expect(ApiClient.post).toHaveBeenCalledWith(
      '/recurring-incomes',
      payload,
      'token-1',
    );
  });

  it('updates a recurring income with PUT', async () => {
    vi.mocked(ApiClient.put).mockResolvedValueOnce({} as never);

    await RecurringIncomeApiClient.update('ri-1', { amount: 1200 }, 'token-1');

    expect(ApiClient.put).toHaveBeenCalledWith(
      '/recurring-incomes/ri-1',
      { amount: 1200 },
      'token-1',
    );
  });

  it('receives a recurring income through the receive endpoint', async () => {
    vi.mocked(ApiClient.post).mockResolvedValueOnce({
      transactionId: 'tx-1',
      recurringIncome: {},
    } as never);
    const payload = {
      receiptDate: '2026-12-01T12:00:00.000Z',
      receivedAmount: 1000,
    };

    const result = await RecurringIncomeApiClient.receive(
      'ri-1',
      payload,
      'token-1',
    );

    expect(ApiClient.post).toHaveBeenCalledWith(
      '/recurring-incomes/ri-1/receive',
      payload,
      'token-1',
    );
    expect(result.transactionId).toBe('tx-1');
  });

  it('deletes a recurring income', async () => {
    vi.mocked(ApiClient.delete).mockResolvedValueOnce({
      success: true,
    } as never);

    await RecurringIncomeApiClient.remove('ri-1', 'token-1');

    expect(ApiClient.delete).toHaveBeenCalledWith(
      '/recurring-incomes/ri-1',
      'token-1',
    );
  });
});
