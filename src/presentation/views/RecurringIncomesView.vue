<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { useAuthStore } from '../store/auth';
import AppLayout from '../layouts/AppLayout.vue';
import { useAccountStore } from '../store/accounts';
import { useConfirm } from '../composables/useConfirm';
import { useCategoryStore } from '../store/categories';
import { useTransactionStore } from '../store/transactions';
import { useExchangeRateStore } from '../store/exchange-rates';
import { useRecurringIncomeStore } from '../store/recurring-incomes';
import RecurringIncomesSection from '../components/recurring-incomes/RecurringIncomesSection.vue';
import type {
  RecurringIncome,
  RecurringIncomeInput,
} from '../../core/entities/RecurringIncome';
import ReceiveRecurringIncomeModal from '../components/recurring-incomes/ReceiveRecurringIncomeModal.vue';

const authStore = useAuthStore();
const accountStore = useAccountStore();
const categoryStore = useCategoryStore();
const transactionStore = useTransactionStore();
const rateStore = useExchangeRateStore();
const recurringIncomeStore = useRecurringIncomeStore();
const { confirm: confirmDialog } = useConfirm();

const isReceiveModalOpen = ref(false);
const incomeToReceive = ref<RecurringIncome | null>(null);

onMounted(async () => {
  if (!authStore.user?.id) return;

  await Promise.all([
    accountStore.fetchAccounts(authStore.user.id),
    categoryStore.fetchCategories(authStore.user.id),
    recurringIncomeStore.fetchRecurringIncomes(),
  ]);
});

async function handleCreate(payload: RecurringIncomeInput) {
  await recurringIncomeStore.createRecurringIncome(payload);
}

async function handleUpdate(id: string, payload: RecurringIncomeInput) {
  await recurringIncomeStore.updateRecurringIncome(id, payload);
}

function handleOpenReceive(id: string) {
  const income = recurringIncomeStore.recurringIncomes.find(
    (row) => row.id === id,
  );
  if (!income) return;
  incomeToReceive.value = income;
  isReceiveModalOpen.value = true;
}

async function handleConfirmReceive(payload: {
  id: string;
  receiptDate?: string;
  receivedAmount?: number;
  accountId?: string;
  note?: string;
  taxWithholdingAmount?: number;
  taxDocumentNumber?: string;
}) {
  const input = {
    receiptDate: payload.receiptDate,
    receivedAmount: payload.receivedAmount,
    accountId: payload.accountId,
    note: payload.note,
  };
  if (payload.taxWithholdingAmount !== undefined) {
    input['taxWithholdingAmount'] = payload.taxWithholdingAmount;
  }
  if (payload.taxDocumentNumber !== undefined) {
    input['taxDocumentNumber'] = payload.taxDocumentNumber;
  }
  await recurringIncomeStore.receiveRecurringIncome(payload.id, input);
  if (authStore.user?.id) {
    await Promise.all([
      accountStore.fetchAccounts(authStore.user.id),
      transactionStore.fetchTransactions(authStore.user.id),
    ]);
  }
}

async function handleDelete(id: string) {
  const confirmed = await confirmDialog({
    title: 'Eliminar ingreso recurrente',
    message:
      '¿Estás seguro de que deseas eliminar este ingreso recurrente? Los cobros ya registrados no se modifican.',
    confirmText: 'Eliminar',
    variant: 'danger',
  });

  if (confirmed) {
    await recurringIncomeStore.deleteRecurringIncome(id);
  }
}
</script>

<template>
  <AppLayout
    title="Ingresos recurrentes"
    subtitle="Declara lo que esperas cobrar cada periodo y registra cada cobro real."
  >
    <div class="space-y-6">
      <RecurringIncomesSection
        :recurring-incomes="recurringIncomeStore.recurringIncomes"
        :accounts="accountStore.accounts"
        :categories="categoryStore.categories"
        :base-currency="rateStore.baseCurrency"
        :is-loading="recurringIncomeStore.isLoading"
        @create="handleCreate"
        @update="handleUpdate"
        @receive="handleOpenReceive"
        @delete="handleDelete"
      />

      <p
        v-if="recurringIncomeStore.error"
        role="alert"
        class="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium"
      >
        {{ recurringIncomeStore.error }}
      </p>

      <ReceiveRecurringIncomeModal
        v-model:open="isReceiveModalOpen"
        :income="incomeToReceive"
        :accounts="accountStore.accounts"
        @receive="handleConfirmReceive"
      />
    </div>
  </AppLayout>
</template>
