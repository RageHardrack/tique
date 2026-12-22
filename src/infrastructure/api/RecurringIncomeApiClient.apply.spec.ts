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

describe('RecurringIncomeApiClient apply to this year receipts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls the apply-tax-category endpoint for the income', async () => {
    vi.mocked(ApiClient.post).mockResolvedValueOnce({ updated: 2 } as never);

    const result = await RecurringIncomeApiClient.applyTaxCategory(
      'ri-1',
      'token-1',
    );

    expect(ApiClient.post).toHaveBeenCalledWith(
      '/recurring-incomes/ri-1/apply-tax-category',
      {},
      'token-1',
    );
    expect(result).toEqual({ updated: 2 });
  });
});
