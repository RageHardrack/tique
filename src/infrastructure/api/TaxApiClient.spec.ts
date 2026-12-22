import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiClient } from './api-client';
import { TaxApiClient } from './TaxApiClient';

vi.mock('./api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('TaxApiClient history and payment category', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests the SUNAT history for the selected year', async () => {
    vi.mocked(ApiClient.get).mockResolvedValueOnce({} as never);

    await TaxApiClient.getHistory('user-1', 2026, 'token-1');

    expect(ApiClient.get).toHaveBeenCalledWith(
      '/tax/history/user-1?year=2026',
      'token-1',
    );
  });

  it('omits the year query when the history year is not supplied', async () => {
    vi.mocked(ApiClient.get).mockResolvedValueOnce({} as never);

    await TaxApiClient.getHistory('user-1');

    expect(ApiClient.get).toHaveBeenCalledWith(
      '/tax/history/user-1',
      undefined,
    );
  });

  it('patches the profile including the SUNAT payment category', async () => {
    vi.mocked(ApiClient.patch).mockResolvedValueOnce({} as never);

    await TaxApiClient.updateProfile(
      'user-1',
      {
        taxProfileEnabled: true,
        taxCountry: 'PE',
        taxRuc: '15548932014',
        taxPaymentCategoryId: 'cat-sunat',
      },
      'token-1',
    );

    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/tax/profile/user-1',
      {
        taxProfileEnabled: true,
        taxCountry: 'PE',
        taxRuc: '15548932014',
        taxPaymentCategoryId: 'cat-sunat',
      },
      'token-1',
    );
  });
});
