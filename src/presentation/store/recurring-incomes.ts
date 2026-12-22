import { ref } from 'vue';

import { defineStore } from 'pinia';

import { useAuthStore } from './auth';
import { RecurringIncomeService } from '../../core/services/RecurringIncomeService';
import { RecurringIncomeApiClient } from '../../infrastructure/api/RecurringIncomeApiClient';
import type {
  ApplyTaxCategoryResult,
  ReceiveRecurringIncomeInput,
  ReceiveRecurringIncomeResult,
  RecurringIncome,
  RecurringIncomeInput,
} from '../../core/entities/RecurringIncome';

export const useRecurringIncomeStore = defineStore('recurring-incomes', () => {
  const recurringIncomes = ref<RecurringIncome[]>([]);
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  function setRows(rows: RecurringIncome[]): void {
    recurringIncomes.value = RecurringIncomeService.sortByNextDueDate(rows);
  }

  async function fetchRecurringIncomes(): Promise<void> {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      const data = await RecurringIncomeApiClient.getAll(authStore.accessToken);
      setRows(data);
    } catch (err: unknown) {
      error.value =
        (err as Error).message || 'Error al cargar ingresos recurrentes';
    } finally {
      isLoading.value = false;
    }
  }

  async function createRecurringIncome(
    payload: RecurringIncomeInput,
  ): Promise<RecurringIncome> {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      const created = await RecurringIncomeApiClient.create(
        payload,
        authStore.accessToken,
      );
      setRows([...recurringIncomes.value, created]);
      return created;
    } catch (err: unknown) {
      error.value =
        (err as Error).message || 'Error al registrar ingreso recurrente';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function updateRecurringIncome(
    id: string,
    payload: Partial<RecurringIncomeInput> & { isActive?: boolean },
  ): Promise<RecurringIncome> {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      const updated = await RecurringIncomeApiClient.update(
        id,
        payload,
        authStore.accessToken,
      );
      setRows(
        recurringIncomes.value.map((row) => (row.id === id ? updated : row)),
      );
      return updated;
    } catch (err: unknown) {
      error.value =
        (err as Error).message || 'Error al actualizar ingreso recurrente';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  /** Registers the receipt and keeps the row with its advanced due date. */
  async function receiveRecurringIncome(
    id: string,
    payload: ReceiveRecurringIncomeInput = {},
  ): Promise<ReceiveRecurringIncomeResult> {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      const response = await RecurringIncomeApiClient.receive(
        id,
        payload,
        authStore.accessToken,
      );
      setRows(
        recurringIncomes.value.map((row) =>
          row.id === id ? response.recurringIncome : row,
        ),
      );
      return response;
    } catch (err: unknown) {
      error.value = (err as Error).message || 'Error al registrar cobro';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  /** D3: user-triggered apply of the stored regime to this year's receipts. */
  async function applyTaxCategory(id: string): Promise<ApplyTaxCategoryResult> {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      return await RecurringIncomeApiClient.applyTaxCategory(
        id,
        authStore.accessToken,
      );
    } catch (err: unknown) {
      error.value =
        (err as Error).message || 'Error al aplicar régimen a los cobros';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function deleteRecurringIncome(id: string): Promise<void> {
    const authStore = useAuthStore();
    isLoading.value = true;
    error.value = null;
    try {
      await RecurringIncomeApiClient.remove(id, authStore.accessToken);
      recurringIncomes.value = recurringIncomes.value.filter(
        (row) => row.id !== id,
      );
    } catch (err: unknown) {
      error.value =
        (err as Error).message || 'Error al eliminar ingreso recurrente';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  return {
    recurringIncomes,
    isLoading,
    error,
    fetchRecurringIncomes,
    createRecurringIncome,
    updateRecurringIncome,
    receiveRecurringIncome,
    applyTaxCategory,
    deleteRecurringIncome,
  };
});
