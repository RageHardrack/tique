import { ref, watch } from 'vue';

import { defineStore } from 'pinia';

import { ApiClient } from '../../infrastructure/api/api-client';
import type { SupportedCurrency } from '../../core/entities/Account';
import {
  CurrencyConverter,
  DEFAULT_EXCHANGE_RATES,
  type ExchangeRates,
} from '../../core/services/CurrencyConverter';

/** Shown when Guilliman rejects a manual sync with 403 (AUTH-13). */
export const SYNC_FORBIDDEN_MESSAGE =
  'Solo un administrador puede sincronizar las tasas.';

const STORAGE_KEY_BASE = 'tique_base_currency';
const LEGACY_STORAGE_KEY_BASE = 'financiapp_base_currency';
const STORAGE_KEY_RATES = 'financiapp_exchange_rates';
const STORAGE_KEY_SOURCES = 'financiapp_exchange_sources';
const STORAGE_KEY_UPDATED = 'financiapp_exchange_updated_at';
const STORAGE_KEY_FETCHED_ON = 'financiapp_exchange_rates_fetched_on';

/**
 * The official rates change once a day (BCV/SUNAT sync runs at 20:00 Caracas,
 * which is 00:00 UTC), so a fetch per UTC day is enough to keep them current.
 */
function currentUtcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * `ApiClient` reports failures as an `Error` carrying the API message, falling
 * back to "Error en la solicitud (Código 403)". A stale role session answers
 * 403, which must read as a permission notice instead of a generic error.
 */
function isForbiddenError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /403|forbidden|prohibid/i.test(message);
}

function loadStoredBase(): SupportedCurrency {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored =
        localStorage.getItem(STORAGE_KEY_BASE) ||
        localStorage.getItem(LEGACY_STORAGE_KEY_BASE);
      if (
        stored === 'USD' ||
        stored === 'PEN' ||
        stored === 'VES' ||
        stored === 'EUR'
      ) {
        return stored as SupportedCurrency;
      }
    }
  } catch {
    // Ignore error
  }
  return 'USD';
}

function loadStoredRates(): ExchangeRates {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY_RATES);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          USD: 1,
          PEN: Number(parsed.PEN) || DEFAULT_EXCHANGE_RATES.PEN,
          VES: Number(parsed.VES) || DEFAULT_EXCHANGE_RATES.VES,
        };
      }
    }
  } catch {
    // Ignore error
  }
  return { ...DEFAULT_EXCHANGE_RATES };
}

function loadStoredSources(): Record<string, string> {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY_SOURCES);
      if (stored) {
        return JSON.parse(stored);
      }
    }
  } catch {
    // Ignore error
  }
  return { USD: 'FIXED', PEN: 'SUNAT', VES: 'BCV' };
}

function loadFetchedOn(): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(STORAGE_KEY_FETCHED_ON);
    }
  } catch {
    // Ignore error
  }
  return null;
}

export const useExchangeRateStore = defineStore('exchangeRates', () => {
  const baseCurrency = ref<SupportedCurrency>(loadStoredBase());
  const rates = ref<ExchangeRates>(loadStoredRates());
  const sources = ref<Record<string, string>>(loadStoredSources());
  const lastUpdated = ref<string | null>(
    typeof localStorage !== 'undefined'
      ? localStorage.getItem(STORAGE_KEY_UPDATED)
      : null,
  );
  const isLoading = ref(false);
  const isSyncing = ref(false);
  const syncError = ref<string | null>(null);
  const lastFetchedOn = ref<string | null>(loadFetchedOn());
  let inFlightFetch: Promise<void> | null = null;

  watch(baseCurrency, (newCurrency) => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_BASE, newCurrency);
      }
    } catch {
      // Ignore error
    }
  });

  function setBaseCurrency(currency: SupportedCurrency) {
    baseCurrency.value = currency;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_BASE, currency);
      }
    } catch {
      // Ignore error
    }
  }

  function updateRate(currency: SupportedCurrency, rate: number) {
    if (currency === 'USD') return; // Base USD is always 1
    if (rate <= 0) return;

    rates.value[currency] = rate;
    sources.value[currency] = 'MANUAL';
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_RATES, JSON.stringify(rates.value));
        localStorage.setItem(
          STORAGE_KEY_SOURCES,
          JSON.stringify(sources.value),
        );
      }
    } catch {
      // Ignore error
    }
  }

  function resetRates() {
    rates.value = { ...DEFAULT_EXCHANGE_RATES };
    sources.value = { USD: 'FIXED', PEN: 'SUNAT', VES: 'BCV' };
    lastFetchedOn.value = null;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEY_RATES);
        localStorage.removeItem(STORAGE_KEY_SOURCES);
        localStorage.removeItem(STORAGE_KEY_UPDATED);
        localStorage.removeItem(STORAGE_KEY_FETCHED_ON);
      }
    } catch {
      // Ignore error
    }
  }

  async function fetchRates() {
    isLoading.value = true;
    try {
      const data = await ApiClient.get<{
        baseCurrency: 'USD';
        rates: { USD: number; PEN: number; VES: number };
        sources: Record<string, string>;
        lastUpdated: string;
      }>('/exchange-rates');

      if (data && data.rates) {
        rates.value = {
          USD: 1,
          PEN: data.rates.PEN || rates.value.PEN,
          VES: data.rates.VES || rates.value.VES,
        };
        if (data.sources) {
          sources.value = data.sources;
        }
        if (data.lastUpdated) {
          lastUpdated.value = data.lastUpdated;
        }
        lastFetchedOn.value = currentUtcDay();
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(STORAGE_KEY_RATES, JSON.stringify(rates.value));
          localStorage.setItem(
            STORAGE_KEY_SOURCES,
            JSON.stringify(sources.value),
          );
          localStorage.setItem(STORAGE_KEY_FETCHED_ON, lastFetchedOn.value);
          if (lastUpdated.value) {
            localStorage.setItem(STORAGE_KEY_UPDATED, lastUpdated.value);
          }
        }
      }
    } catch {
      // Silently fall back to cached local storage rates
    } finally {
      isLoading.value = false;
    }
  }

  /**
   * Fetches the official rates at most once per UTC day, so a form that opens
   * later the same day never waits for a request just to show the daily rate.
   */
  async function ensureFreshRates(): Promise<void> {
    if (inFlightFetch) return inFlightFetch;
    if (lastFetchedOn.value === currentUtcDay()) return;

    inFlightFetch = fetchRates().finally(() => {
      inFlightFetch = null;
    });
    return inFlightFetch;
  }

  async function syncRates(token?: string | null) {
    isSyncing.value = true;
    syncError.value = null;
    try {
      await ApiClient.post('/exchange-rates/sync', {}, token);
      await fetchRates();
    } catch (error) {
      if (isForbiddenError(error)) {
        syncError.value = SYNC_FORBIDDEN_MESSAGE;
        return;
      }
      throw error;
    } finally {
      isSyncing.value = false;
    }
  }

  function convert(
    amount: number,
    fromCurrency: string,
    toCurrency?: string,
    exchangeRate?: number | null,
  ): number {
    const target = (toCurrency || baseCurrency.value) as SupportedCurrency;
    return CurrencyConverter.convertTransaction(
      amount,
      fromCurrency,
      target,
      exchangeRate,
      rates.value,
    );
  }

  return {
    baseCurrency,
    rates,
    sources,
    lastUpdated,
    isLoading,
    isSyncing,
    syncError,
    setBaseCurrency,
    updateRate,
    resetRates,
    fetchRates,
    ensureFreshRates,
    syncRates,
    convert,
  };
});
