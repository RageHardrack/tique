<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';

import { useAuthStore } from '../../store/auth';
import type { Account } from '../../../core/entities/Account';
import { useExchangeRateStore } from '../../store/exchange-rates';
import { DateFormatter } from '../../../core/services/DateFormatter';
import { useRecurringIncomeStore } from '../../store/recurring-incomes';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';
import { SunatProfilePolicy } from '../../../core/services/SunatProfilePolicy';
import { TaxWithholdingService } from '../../../core/services/TaxWithholdingService';
import { RecurringIncomeService } from '../../../core/services/RecurringIncomeService';

interface Props {
  open: boolean;
  income: RecurringIncome | null;
  accounts: Account[];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (
    e: 'receive',
    payload: {
      id: string;
      receiptDate?: string;
      receivedAmount?: number;
      accountId?: string;
      note?: string;
      taxWithholdingAmount?: number;
      taxDocumentNumber?: string;
    },
  ): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

const authStore = useAuthStore();
const rateStore = useExchangeRateStore();
const recurringIncomeStore = useRecurringIncomeStore();

const form = reactive<{
  accountId: string;
  receiptDate: string;
  receivedAmount: number | '';
  note: string;
  taxWithholdingAmount: number | '';
  taxDocumentNumber: string;
}>({
  accountId: '',
  receiptDate: '',
  receivedAmount: '',
  note: '',
  taxWithholdingAmount: 0,
  taxDocumentNumber: '',
});

const errors = ref<string[]>([]);
/** The API's own message (e.g. Guilliman's 400) shown in the modal error state. */
const serverError = ref<string | null>(null);
const isSubmitting = ref(false);
/** True between emitting receive and the store reporting the outcome. */
let awaitingStore = false;

const selectedAccount = computed(() =>
  props.accounts.find((account) => account.id === form.accountId),
);

const incomeCurrency = computed(
  () => props.income?.currency || selectedAccount.value?.currency || 'USD',
);

const accountCurrency = computed(
  () => selectedAccount.value?.currency || incomeCurrency.value,
);

const isCrossCurrency = computed(() =>
  RecurringIncomeService.requiresReceivedAmount(
    incomeCurrency.value,
    accountCurrency.value,
  ),
);

const isSunatActive = computed(() =>
  SunatProfilePolicy.isActive(authStore.user),
);

const isFourthCategory = computed(
  () =>
    isSunatActive.value &&
    props.income?.taxCategory === 'FOURTH_CATEGORY_INCOME',
);

const displayedErrors = computed(() => {
  const list = [...errors.value];
  if (serverError.value) list.push(serverError.value);
  return list;
});

/** Prefills the editable amount in the receiving account's currency. */
function suggestAmount() {
  if (!props.income) return;

  form.receivedAmount = RecurringIncomeService.suggestReceivedAmount({
    amount: props.income.amount,
    incomeCurrency: props.income.currency,
    accountCurrency: accountCurrency.value,
    convertFn: (amount, from, to) => rateStore.convert(amount, from, to),
  });
}

function suggestWithholding() {
  if (!isFourthCategory.value) {
    form.taxWithholdingAmount = 0;
    return;
  }
  const rawAmount = form.receivedAmount;
  const amount = rawAmount === '' ? 0 : Number(rawAmount);
  form.taxWithholdingAmount = TaxWithholdingService.suggestForReceipt({
    amount,
    currency: accountCurrency.value,
    convertToPen: (value, from) => rateStore.convert(value, from, 'PEN'),
  });
}

watch(
  () => [form.receivedAmount, accountCurrency.value, isFourthCategory.value],
  () => {
    if (!props.open || !props.income) return;
    suggestWithholding();
  },
);

function selectAccount(accountId: string) {
  form.accountId = accountId;
  suggestAmount();
  suggestWithholding();
}

watch(
  () => [props.open, props.income],
  ([open]) => {
    if (!open || !props.income) return;

    form.accountId = props.income.accountId;
    form.receiptDate = DateFormatter.toInputDate();
    suggestAmount();
    form.note = `Cobro recurrente: ${props.income.name}`;
    form.taxDocumentNumber = '';
    suggestWithholding();
    errors.value = [];
    serverError.value = null;
    isSubmitting.value = false;
    awaitingStore = false;
  },
  { immediate: true },
);

// The view performs the receipt through the store: a rejected call keeps the
// modal open with the API message, a successful one closes it.
watch(
  () => recurringIncomeStore.isLoading,
  (loading) => {
    if (!awaitingStore || !props.open) return;
    if (loading) return;

    awaitingStore = false;
    isSubmitting.value = false;
    if (recurringIncomeStore.error) {
      serverError.value = recurringIncomeStore.error;
      return;
    }
    isOpen.value = false;
  },
);

function handleSubmit() {
  if (!props.income) return;

  const rawAmount = form.receivedAmount;
  const receivedAmount = rawAmount === '' ? Number.NaN : Number(rawAmount);
  const issues = RecurringIncomeService.validateReceipt({
    receivedAmount,
    incomeCurrency: incomeCurrency.value,
    accountCurrency: accountCurrency.value,
  });

  if (issues.length > 0) {
    errors.value = issues;
    return;
  }

  let taxWithholdingAmount: number | undefined;
  let taxDocumentNumber: string | undefined;

  if (isFourthCategory.value) {
    const rawWithholding = form.taxWithholdingAmount;
    const withholding = rawWithholding === '' ? 0 : Number(rawWithholding);
    if (!Number.isFinite(withholding) || withholding < 0) {
      errors.value = ['La retención no puede ser negativa.'];
      return;
    }
    taxWithholdingAmount = withholding;
    const rhe = form.taxDocumentNumber.trim();
    if (rhe) taxDocumentNumber = rhe;
  }

  errors.value = [];
  serverError.value = null;
  awaitingStore = true;
  isSubmitting.value = true;
  const payload: {
    id: string;
    receiptDate?: string;
    receivedAmount: number;
    accountId?: string;
    note?: string;
    taxWithholdingAmount?: number;
    taxDocumentNumber?: string;
  } = {
    id: props.income.id,
    receiptDate: form.receiptDate
      ? DateFormatter.toIsoString(form.receiptDate)
      : undefined,
    receivedAmount,
    accountId: form.accountId || undefined,
    note: form.note.trim() || undefined,
  };
  if (isFourthCategory.value) {
    payload.taxWithholdingAmount = taxWithholdingAmount;
    if (taxDocumentNumber) payload.taxDocumentNumber = taxDocumentNumber;
  }
  emit('receive', payload);
}
</script>

<template>
  <UModal v-model:open="isOpen" :dismissible="false">
    <template #content>
      <div
        data-testid="receive-income-form"
        class="p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto bg-white dark:bg-[#162032] text-slate-900 dark:text-[#f1f5f9]"
      >
        <header
          class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#283a59]/60"
        >
          <div class="flex items-center gap-2.5">
            <div
              class="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
            >
              <UIcon name="i-heroicons-check-badge" class="h-5 w-5" />
            </div>
            <div>
              <h3 class="text-base font-bold">Registrar cobro</h3>
              <p class="text-xs text-slate-500 dark:text-[#94a3b8]">
                Confirma el monto real antes de acreditarlo en la cuenta.
              </p>
            </div>
          </div>
          <UButton
            data-testid="receive-income-close"
            color="neutral"
            variant="ghost"
            icon="i-heroicons-x-mark"
            aria-label="Cerrar"
            class="min-h-[40px] min-w-[40px]"
            @click="isOpen = false"
          />
        </header>

        <div
          v-if="income"
          class="p-3.5 rounded-xl border border-slate-200/80 dark:border-[#283a59] bg-slate-50/60 dark:bg-[#0f1523]/80 flex items-center justify-between"
        >
          <div>
            <span class="text-xs text-slate-500 dark:text-slate-400 block">
              Ingreso a cobrar
            </span>
            <span class="text-sm font-bold text-slate-900 dark:text-white">
              {{ income.name }}
            </span>
          </div>
          <div class="text-right">
            <span class="text-xs text-slate-500 dark:text-slate-400 block">
              Monto nominal
            </span>
            <span
              class="text-sm font-black text-slate-900 dark:text-white bg-slate-200/50 dark:bg-slate-800/80 px-2 py-0.5 rounded-md"
            >
              {{ CurrencyFormatter.format(income.amount, income.currency) }}
            </span>
          </div>
        </div>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div class="space-y-1">
            <span
              class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Cuenta de destino
            </span>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                v-for="acc in accounts"
                :key="acc.id"
                :data-testid="`receive-income-account-${acc.id}`"
                type="button"
                class="p-2.5 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer min-h-[44px] flex flex-col justify-center"
                :class="[
                  form.accountId === acc.id
                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#162032] text-slate-700 dark:text-slate-300',
                ]"
                @click="selectAccount(acc.id)"
              >
                <span class="truncate">{{ acc.name }}</span>
                <span class="text-[10px] text-slate-400 font-mono">{{
                  acc.currency
                }}</span>
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label
                class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Fecha de cobro
              </label>
              <input
                id="receive-income-date"
                v-model="form.receiptDate"
                data-testid="receive-income-date"
                type="date"
                class="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
              />
            </div>

            <div class="space-y-1">
              <label
                class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Monto recibido
                <span
                  data-testid="receive-income-amount-label"
                  class="text-slate-400 font-mono"
                >
                  ({{ accountCurrency }})
                </span>
              </label>
              <p
                v-if="isCrossCurrency"
                data-testid="receive-income-conversion-hint"
                class="text-[11px] text-slate-400"
              >
                El ingreso es en {{ incomeCurrency }}: el monto se acredita en
                {{ accountCurrency }} y puedes ajustarlo.
              </p>
              <input
                id="receive-income-amount"
                v-model.number="form.receivedAmount"
                data-testid="receive-income-amount"
                type="number"
                inputmode="decimal"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                class="w-full px-3 py-2.5 text-base font-bold rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[48px] font-mono"
              />
            </div>
          </div>

          <div
            v-if="isFourthCategory"
            class="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0f1523]/60 space-y-3"
          >
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label
                  for="receive-income-withholding"
                  class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Retención 8% (PEN)
                </label>
                <p class="text-[11px] text-slate-400">
                  Sugerida automáticamente (8% si el monto en soles supera S/
                  1,500).
                </p>
                <input
                  id="receive-income-withholding"
                  v-model.number="form.taxWithholdingAmount"
                  data-testid="receive-income-withholding"
                  type="number"
                  inputmode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  class="w-full px-3 py-2.5 text-base font-bold rounded-xl bg-white dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px] font-mono"
                />
              </div>

              <div class="space-y-1">
                <label
                  for="receive-income-rhe"
                  class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  N° de Recibo por Honorarios (RHE)
                </label>
                <input
                  id="receive-income-rhe"
                  v-model="form.taxDocumentNumber"
                  data-testid="receive-income-rhe"
                  type="text"
                  placeholder="Ej: E001-45"
                  class="w-full px-3 py-2.5 text-sm rounded-xl bg-white dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
                />
              </div>
            </div>
          </div>

          <div class="space-y-1">
            <label
              class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Nota del movimiento
            </label>
            <input
              id="receive-income-note"
              v-model="form.note"
              data-testid="receive-income-note"
              type="text"
              placeholder="Descripción en el historial de movimientos"
              class="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
            />
          </div>

          <div
            v-if="displayedErrors.length > 0"
            data-testid="receive-income-errors"
            role="alert"
            class="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium space-y-1"
          >
            <p v-for="issue in displayedErrors" :key="issue">{{ issue }}</p>
          </div>

          <div
            class="pt-2 flex items-center gap-2 border-t border-slate-100 dark:border-[#283a59]/60"
          >
            <UButton
              data-testid="receive-income-cancel"
              color="neutral"
              variant="ghost"
              class="min-h-[44px] flex-1 font-semibold justify-center"
              @click="isOpen = false"
            >
              Cancelar
            </UButton>
            <button
              data-testid="receive-income-submit"
              type="button"
              :disabled="isSubmitting"
              class="flex-1 min-h-[44px] rounded-lg bg-emerald-600 text-white text-sm font-bold shadow-md cursor-pointer hover:bg-emerald-700 transition-colors disabled:opacity-60"
              @click="handleSubmit"
            >
              Registrar cobro
            </button>
          </div>
        </form>
      </div>
    </template>
  </UModal>
</template>
