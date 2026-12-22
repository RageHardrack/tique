import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from './auth';
import { useTaxStore } from './tax.store';
import { TaxApiClient } from '../../infrastructure/api/TaxApiClient';

vi.mock('../../infrastructure/api/TaxApiClient', () => ({
  TaxApiClient: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    getProjection: vi.fn(),
    getDeductibles: vi.fn(),
    getHistory: vi.fn(),
  },
}));

const history = {
  fiscalYear: 2026,
  rucLastDigit: 4,
  dueDateSource: 'SUNAT_TABLE' as const,
  paymentCategoryId: 'cat-sunat',
  months: [],
  annualPayments: [],
  upcomingDueDates: [],
};

describe('tax store — SUNAT history and payment category', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    const auth = useAuthStore();
    auth.accessToken = 'token-1';
    const store = useTaxStore();
    store.profile = {
      taxProfileEnabled: true,
      taxCountry: 'PE',
      taxRuc: '15548932014',
      taxPaymentCategoryId: null,
    };
  });

  it('defaults taxPaymentCategoryId to null and stores the fetched link', async () => {
    const store = useTaxStore();
    expect(store.profile.taxPaymentCategoryId).toBeNull();

    vi.mocked(TaxApiClient.getProfile).mockResolvedValueOnce({
      taxProfileEnabled: true,
      taxCountry: 'PE',
      taxRuc: '15548932014',
      taxPaymentCategoryId: 'cat-sunat',
    });

    await store.fetchProfile('user-1');

    expect(store.profile.taxPaymentCategoryId).toBe('cat-sunat');
  });

  it('updates the payment category with the current profile fields and refreshes history', async () => {
    const store = useTaxStore();
    store.profile = {
      taxProfileEnabled: true,
      taxCountry: 'PE',
      taxRuc: '15548932014',
      taxPaymentCategoryId: null,
    };
    store.selectedYear = 2026;

    vi.mocked(TaxApiClient.updateProfile).mockResolvedValueOnce({
      taxProfileEnabled: true,
      taxCountry: 'PE',
      taxRuc: '15548932014',
      taxPaymentCategoryId: 'cat-sunat',
    });
    vi.mocked(TaxApiClient.getHistory).mockResolvedValueOnce(history);

    await store.updatePaymentCategory('user-1', 'cat-sunat');

    expect(TaxApiClient.updateProfile).toHaveBeenCalledWith(
      'user-1',
      {
        taxProfileEnabled: true,
        taxCountry: 'PE',
        taxRuc: '15548932014',
        taxPaymentCategoryId: 'cat-sunat',
      },
      'token-1',
    );
    expect(store.profile.taxPaymentCategoryId).toBe('cat-sunat');
    expect(TaxApiClient.getHistory).toHaveBeenCalledWith(
      'user-1',
      2026,
      'token-1',
    );
    expect(store.history).toEqual(history);
  });

  it('fetches the history alongside projection and deductibles when the year changes', async () => {
    const store = useTaxStore();
    vi.mocked(TaxApiClient.getProjection).mockResolvedValueOnce({
      year: 2025,
    } as never);
    vi.mocked(TaxApiClient.getDeductibles).mockResolvedValueOnce([]);
    vi.mocked(TaxApiClient.getHistory).mockResolvedValueOnce({
      ...history,
      fiscalYear: 2025,
    });

    await store.changeYear('user-1', 2025);

    expect(TaxApiClient.getProjection).toHaveBeenCalledWith(
      'user-1',
      2025,
      'token-1',
    );
    expect(TaxApiClient.getDeductibles).toHaveBeenCalledWith(
      'user-1',
      2025,
      'token-1',
    );
    expect(TaxApiClient.getHistory).toHaveBeenCalledWith(
      'user-1',
      2025,
      'token-1',
    );
    expect(store.selectedYear).toBe(2025);
    expect(store.history?.fiscalYear).toBe(2025);
  });

  it('stores the history when fetched and shows the SUNAT history error copy on failure', async () => {
    const store = useTaxStore();
    vi.mocked(TaxApiClient.getHistory).mockResolvedValueOnce(history);

    await store.fetchHistory('user-1', 2026);

    expect(store.history).toEqual(history);
    expect(store.historyError).toBeNull();

    vi.mocked(TaxApiClient.getHistory).mockRejectedValueOnce(
      new Error('Año inválido'),
    );

    await store.fetchHistory('user-1', 1999);

    expect(store.historyError).toBe('Error al cargar el historial SUNAT');
  });

  it.each([
    {
      label: 'a disabled profile in Peru',
      profile: { taxProfileEnabled: false, taxCountry: 'PE' },
    },
    {
      label: 'an enabled profile outside Peru',
      profile: { taxProfileEnabled: true, taxCountry: 'VE' },
    },
  ])('never calls GET /tax/history for $label', async ({ profile }) => {
    const store = useTaxStore();
    store.profile = {
      taxProfileEnabled: profile.taxProfileEnabled,
      taxCountry: profile.taxCountry,
      taxRuc: '15548932014',
      taxPaymentCategoryId: 'cat-sunat',
    };

    await store.fetchHistory('user-1', 2026);

    expect(TaxApiClient.getHistory).not.toHaveBeenCalled();
    expect(store.history).toBeNull();
    expect(store.historyError).toBeNull();
  });

  it('changes the year without fetching history for an inactive profile', async () => {
    const store = useTaxStore();
    store.profile = {
      taxProfileEnabled: true,
      taxCountry: 'VE',
      taxRuc: null,
      taxPaymentCategoryId: null,
    };
    vi.mocked(TaxApiClient.getProjection).mockResolvedValueOnce({
      year: 2025,
    } as never);
    vi.mocked(TaxApiClient.getDeductibles).mockResolvedValueOnce([]);

    await store.changeYear('user-1', 2025);

    expect(TaxApiClient.getProjection).toHaveBeenCalledWith(
      'user-1',
      2025,
      'token-1',
    );
    expect(TaxApiClient.getDeductibles).toHaveBeenCalledWith(
      'user-1',
      2025,
      'token-1',
    );
    expect(TaxApiClient.getHistory).not.toHaveBeenCalled();
    expect(store.selectedYear).toBe(2025);
  });

  it('updates the payment category without fetching history for an inactive profile', async () => {
    const store = useTaxStore();
    vi.mocked(TaxApiClient.updateProfile).mockResolvedValueOnce({
      taxProfileEnabled: true,
      taxCountry: 'VE',
      taxRuc: null,
      taxPaymentCategoryId: 'cat-sunat',
    });

    await store.updatePaymentCategory('user-1', 'cat-sunat');

    expect(TaxApiClient.getHistory).not.toHaveBeenCalled();
  });
});
