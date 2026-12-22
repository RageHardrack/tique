import { ref } from 'vue';

import { defineStore } from 'pinia';

import { useAuthStore } from './auth';
import { TaxApiClient } from '../../infrastructure/api/TaxApiClient';
import { SunatProfilePolicy } from '../../core/services/SunatProfilePolicy';
import {
  LIMA_TIME_ZONE,
  ZonedCalendar,
} from '../../core/services/ZonedCalendar';
import type {
  TaxDeductibleItem,
  TaxHistoryResult,
  TaxProfile,
  TaxProjectionResult,
} from '../../core/entities/Tax';

/**
 * SUNAT's fiscal year is a Peruvian calendar year (S2), so the default year is
 * Lima's, not the browser's: at 03:00 UTC on January 1 a Lima user is still in
 * the previous fiscal year, exactly like Guilliman's tax surfaces.
 */
function currentFiscalYear(): number {
  return ZonedCalendar.monthKey(new Date(), LIMA_TIME_ZONE).year;
}

const HISTORY_LOAD_ERROR = 'Error al cargar el historial SUNAT';

export const useTaxStore = defineStore('tax', () => {
  const profile = ref<TaxProfile>({
    taxProfileEnabled: false,
    taxCountry: 'PE',
    taxRuc: null,
    taxPaymentCategoryId: null,
  });

  const projection = ref<TaxProjectionResult | null>(null);
  const deductibles = ref<TaxDeductibleItem[]>([]);
  const history = ref<TaxHistoryResult | null>(null);
  const historyError = ref<string | null>(null);
  const selectedYear = ref<number>(currentFiscalYear());
  const isLoading = ref<boolean>(false);
  const error = ref<string | null>(null);

  async function fetchProfile(userId: string) {
    const authStore = useAuthStore();
    try {
      profile.value = await TaxApiClient.getProfile(
        userId,
        authStore.accessToken,
      );
    } catch (err: any) {
      error.value = err.message || 'Error al obtener perfil tributario';
    }
  }

  async function updateProfile(
    userId: string,
    payload: {
      taxProfileEnabled?: boolean;
      taxCountry?: string;
      taxRuc?: string;
      taxPaymentCategoryId?: string | null;
    },
  ) {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      profile.value = await TaxApiClient.updateProfile(
        userId,
        payload,
        authStore.accessToken,
      );
      if (profile.value.taxProfileEnabled) {
        await fetchProjection(userId, selectedYear.value);
        await fetchDeductibles(userId, selectedYear.value);
      }
      return profile.value;
    } catch (err: any) {
      error.value = err.message || 'Error al actualizar perfil tributario';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchProjection(userId: string, year?: number) {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      const yr = year || selectedYear.value;
      projection.value = await TaxApiClient.getProjection(
        userId,
        yr,
        authStore.accessToken,
      );
    } catch (err: any) {
      error.value = err.message || 'Error al calcular proyección tributaria';
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchDeductibles(userId: string, year?: number) {
    const authStore = useAuthStore();
    try {
      const yr = year || selectedYear.value;
      deductibles.value = await TaxApiClient.getDeductibles(
        userId,
        yr,
        authStore.accessToken,
      );
    } catch (err: any) {
      error.value = err.message || 'Error al obtener gastos deducibles';
    }
  }

  async function fetchHistory(userId: string, year?: number) {
    if (!SunatProfilePolicy.isActive(profile.value)) {
      history.value = null;
      historyError.value = null;
      return;
    }
    const authStore = useAuthStore();
    historyError.value = null;
    try {
      const yr = year || selectedYear.value;
      history.value = await TaxApiClient.getHistory(
        userId,
        yr,
        authStore.accessToken,
      );
    } catch {
      history.value = null;
      historyError.value = HISTORY_LOAD_ERROR;
    }
  }

  /** D5: persists the profile's SUNAT payment category (subtree root). */
  async function updatePaymentCategory(
    userId: string,
    categoryId: string | null,
  ) {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      profile.value = await TaxApiClient.updateProfile(
        userId,
        {
          taxProfileEnabled: profile.value.taxProfileEnabled,
          taxCountry: profile.value.taxCountry,
          taxRuc: profile.value.taxRuc ?? undefined,
          taxPaymentCategoryId: categoryId,
        },
        authStore.accessToken,
      );
      if (SunatProfilePolicy.isActive(profile.value)) {
        await fetchHistory(userId, selectedYear.value);
      }
      return profile.value;
    } catch (err: any) {
      error.value = err.message || 'Error al actualizar perfil tributario';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function changeYear(userId: string, year: number) {
    selectedYear.value = year;
    await Promise.all([
      fetchProjection(userId, year),
      fetchDeductibles(userId, year),
      fetchHistory(userId, year),
    ]);
  }

  return {
    profile,
    projection,
    deductibles,
    history,
    historyError,
    selectedYear,
    isLoading,
    error,
    fetchProfile,
    updateProfile,
    fetchProjection,
    fetchDeductibles,
    fetchHistory,
    updatePaymentCategory,
    changeYear,
  };
});
