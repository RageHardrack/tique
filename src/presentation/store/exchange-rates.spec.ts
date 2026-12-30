import { createPinia, setActivePinia } from 'pinia';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useExchangeRateStore } from './exchange-rates';

function mockRatesResponse(ves: number) {
  return {
    ok: true,
    json: async () => ({
      baseCurrency: 'USD',
      rates: { USD: 1, PEN: 3.356, VES: ves },
      sources: { USD: 'FIXED', PEN: 'SUNAT', VES: 'BCV' },
      lastUpdated: '2026-08-29T20:00:00.000Z',
    }),
  } as any;
}

describe('useExchangeRateStore', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should initialize with default base currency and rates', () => {
    const store = useExchangeRateStore();
    expect(store.baseCurrency).toBe('USD');
    expect(store.rates.USD).toBe(1);
    expect(store.rates.PEN).toBe(3.75);
    expect(store.rates.VES).toBe(39.5);
  });

  it('should change base currency', () => {
    const store = useExchangeRateStore();
    store.setBaseCurrency('PEN');
    expect(store.baseCurrency).toBe('PEN');
  });

  it('should update exchange rate', () => {
    const store = useExchangeRateStore();
    store.updateRate('PEN', 3.8);
    expect(store.rates.PEN).toBe(3.8);
  });

  it('should reset exchange rates to defaults', () => {
    const store = useExchangeRateStore();
    store.updateRate('PEN', 4.2);
    store.updateRate('VES', 45);
    store.resetRates();

    expect(store.rates.PEN).toBe(3.75);
    expect(store.rates.VES).toBe(39.5);
  });

  it('should convert amount to current base currency', () => {
    const store = useExchangeRateStore();
    // Default base is USD
    const inUSD = store.convert(375, 'PEN');
    expect(inUSD).toBe(100);

    store.setBaseCurrency('PEN');
    const inPEN = store.convert(100, 'USD');
    expect(inPEN).toBe(375);
  });

  it('should fetch official rates from backend API and update store', async () => {
    const store = useExchangeRateStore();

    vi.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        baseCurrency: 'USD',
        rates: { USD: 1, PEN: 3.356, VES: 791.66 },
        sources: { USD: 'FIXED', PEN: 'SUNAT', VES: 'BCV' },
        lastUpdated: '2026-08-29T20:00:00.000Z',
      }),
    } as any);

    await store.fetchRates();

    expect(store.rates.PEN).toBe(3.356);
    expect(store.rates.VES).toBe(791.66);
    expect(store.sources.PEN).toBe('SUNAT');
    expect(store.sources.VES).toBe('BCV');
    expect(store.lastUpdated).toBe('2026-08-29T20:00:00.000Z');
  });

  it('should persist base currency to localStorage on direct assignment', async () => {
    const store = useExchangeRateStore();
    store.baseCurrency = 'PEN';
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(localStorage.getItem('tique_base_currency')).toBe('PEN');
  });

  it('should persist base currency to localStorage on setBaseCurrency call', () => {
    const store = useExchangeRateStore();
    store.setBaseCurrency('VES');
    expect(localStorage.getItem('tique_base_currency')).toBe('VES');
  });

  it('should restore base currency from localStorage upon store initialization', () => {
    localStorage.setItem('tique_base_currency', 'PEN');
    const store = useExchangeRateStore();
    expect(store.baseCurrency).toBe('PEN');
  });

  it('should restore base currency from legacy storage key financiapp_base_currency', () => {
    localStorage.setItem('financiapp_base_currency', 'VES');
    const store = useExchangeRateStore();
    expect(store.baseCurrency).toBe('VES');
  });

  it('should fall back to USD when stored currency is invalid or corrupted', () => {
    localStorage.setItem('tique_base_currency', 'INVALID_CURRENCY');
    const store = useExchangeRateStore();
    expect(store.baseCurrency).toBe('USD');
  });

  describe('syncRates (AUTH-13)', () => {
    it('maps a 403 to a short Spanish permission message without retrying or refreshing rates', async () => {
      const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ message: 'Forbidden resource', statusCode: 403 }),
      } as Response);

      const store = useExchangeRateStore();

      await expect(store.syncRates('user-token')).resolves.toBeUndefined();

      expect(store.syncError).toBe(
        'Solo un administrador puede sincronizar las tasas.',
      );
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(store.isSyncing).toBe(false);
    });

    it('maps a bodiless 403 to the same permission message', async () => {
      vi.spyOn(global, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => {
          throw new Error('no body');
        },
      } as unknown as Response);

      const store = useExchangeRateStore();

      await store.syncRates('user-token');

      expect(store.syncError).toBe(
        'Solo un administrador puede sincronizar las tasas.',
      );
    });

    it('posts the sync with the session token and refreshes the rates on success', async () => {
      const fetchSpy = vi
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({}),
        } as Response)
        .mockResolvedValueOnce(mockRatesResponse(900.5));

      const store = useExchangeRateStore();

      await store.syncRates('admin-token');

      expect(store.syncError).toBeNull();
      expect(store.rates.VES).toBe(900.5);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/exchange-rates/sync');
      expect(init.method).toBe('POST');
      expect((init.headers as Record<string, string>).Authorization).toBe(
        'Bearer admin-token',
      );
    });
  });

  describe('ensureFreshRates', () => {
    it('fetches the official rates once per UTC day', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-25T12:00:00.000Z'));
      const fetchSpy = vi
        .spyOn(global, 'fetch')
        .mockResolvedValue(mockRatesResponse(886.2271));

      const store = useExchangeRateStore();
      await store.ensureFreshRates();
      expect(store.rates.VES).toBe(886.2271);

      await store.ensureFreshRates();
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      vi.setSystemTime(new Date('2026-10-26T12:00:00.000Z'));
      await store.ensureFreshRates();
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('retries on the next call when the request fails', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-25T12:00:00.000Z'));
      const fetchSpy = vi
        .spyOn(global, 'fetch')
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(mockRatesResponse(886.2271));

      const store = useExchangeRateStore();
      await store.ensureFreshRates();
      expect(store.rates.VES).toBe(39.5);

      await store.ensureFreshRates();
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(store.rates.VES).toBe(886.2271);
    });

    it('reuses a cached fetch from a previous load on the same day', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-25T12:00:00.000Z'));
      localStorage.setItem(
        'financiapp_exchange_rates_fetched_on',
        '2026-10-25',
      );

      const fetchSpy = vi.spyOn(global, 'fetch');

      const store = useExchangeRateStore();
      await store.ensureFreshRates();

      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });
});
