<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';

import SharedExpensesDialog from './SharedExpensesDialog.vue';
import { SUPPORTED_CURRENCIES } from '../../../core/services/CurrencyFormatter';
import type { Account } from '../../../core/entities/Account';
import type { Category } from '../../../core/entities/Category';
import type {
  ConfirmSettlementActionPayload,
  CreateSettlementInput,
  SharedBill,
  SharedBillShare,
  Settlement,
} from '../../../core/entities/SharedExpense';

type SettlementMode = 'markPaid' | 'recordPayment' | 'confirm';

interface Props {
  open: boolean;
  mode: SettlementMode;
  bill: SharedBill | null;
  share?: SharedBillShare | null;
  settlement?: Settlement | null;
  remainingAmount?: number | null;
  currentUserId: string;
  accounts: Account[];
  categories: Category[];
  error?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  share: null,
  settlement: null,
  remainingAmount: null,
  error: null,
});

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (
    e: 'submit',
    payload: CreateSettlementInput | ConfirmSettlementActionPayload,
  ): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

const form = reactive<{
  amount: number | null;
  currency: string;
  exchangeRate: number | null;
  recordLedger: boolean;
  accountId: string;
  categoryId: string;
}>({
  amount: null,
  currency: 'USD',
  exchangeRate: null,
  recordLedger: false,
  accountId: '',
  categoryId: '',
});

const localError = ref<string | null>(null);

const title = computed(() => {
  if (props.mode === 'markPaid') return 'Marcar como pagado';
  if (props.mode === 'recordPayment') return 'Registrar pago';
  return 'Confirmar pago';
});

const expenseCategories = computed(() =>
  props.categories.filter((category) => category.type === 'EXPENSE'),
);

const showLedger = computed(
  () =>
    props.mode === 'confirm' &&
    !!props.bill &&
    props.bill.payerUserId === props.currentUserId,
);

const billCurrency = computed(() => props.bill?.currency || 'USD');

const requiresExchangeRate = computed(
  () =>
    form.currency.toUpperCase() !== billCurrency.value.toUpperCase(),
);

watch(
  () => [props.open, props.mode, props.bill?.id, props.share?.id, props.settlement?.id] as const,
  ([open]) => {
    if (!open) return;
    localError.value = null;
    form.recordLedger = false;
    form.exchangeRate = null;
    form.accountId = props.accounts[0]?.id ?? '';
    form.categoryId = expenseCategories.value[0]?.id ?? '';
    if (props.mode === 'confirm' && props.settlement) {
      form.amount = props.settlement.amount;
      form.currency = props.settlement.currency;
      form.exchangeRate = props.settlement.exchangeRate ?? null;
    } else {
      const shareRemaining =
        props.remainingAmount ??
        (props.share
          ? Math.round(
              (props.share.amount - props.share.amountSettled) * 100,
            ) / 100
          : null);
      form.amount = shareRemaining;
      form.currency = billCurrency.value;
    }
  },
  { immediate: true },
);

function handleSubmit() {
  localError.value = null;
  if (props.mode === 'confirm') {
    const payload: ConfirmSettlementActionPayload = {};
    if (showLedger.value && form.recordLedger) {
      if (form.accountId) payload.creditorAccountId = form.accountId;
      if (form.categoryId) payload.payerCategoryId = form.categoryId;
    }
    if (requiresExchangeRate.value && form.exchangeRate) {
      payload.exchangeRate = form.exchangeRate;
    }
    emit('submit', payload);
    return;
  }

  const amount = Number(form.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    localError.value = 'El monto debe ser mayor a 0';
    return;
  }
  const remaining = props.remainingAmount ?? 0;
  if (props.remainingAmount !== null && amount > remaining + 1e-9) {
    localError.value = 'El monto no puede superar lo que falta por pagar';
    return;
  }

  const payload: CreateSettlementInput = { amount };
  if (requiresExchangeRate.value) {
    payload.paidCurrency = form.currency;
    payload.paidAmount = amount;
    payload.exchangeRate = form.exchangeRate;
  }
  emit('submit', payload);
}
</script>

<template>
  <SharedExpensesDialog :open="isOpen" :title="title" @update:open="isOpen = $event">
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="space-y-1.5 text-sm">
            <span class="font-semibold text-slate-700 dark:text-slate-200">
              Monto
            </span>
            <input
              v-model.number="form.amount"
              data-testid="settlement-amount"
              type="number"
              inputmode="decimal"
              step="0.01"
              :disabled="mode === 'confirm'"
              class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label class="space-y-1.5 text-sm">
            <span class="font-semibold text-slate-700 dark:text-slate-200">
              Moneda
            </span>
            <select
              v-model="form.currency"
              :disabled="mode === 'confirm'"
              class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm disabled:opacity-60"
            >
              <option
                v-for="currency in SUPPORTED_CURRENCIES"
                :key="currency.code"
                :value="currency.code"
              >
                {{ currency.code }}
              </option>
            </select>
          </label>

          <label
            v-if="requiresExchangeRate"
            class="sm:col-span-2 space-y-1.5 text-sm"
          >
            <span class="font-semibold text-slate-700 dark:text-slate-200">
              Tipo de cambio
            </span>
            <input
              v-model.number="form.exchangeRate"
              type="number"
              inputmode="decimal"
              step="0.0001"
              class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
            />
          </label>
        </div>

        <div
          v-if="showLedger"
          class="space-y-3 rounded-xl border border-slate-200 dark:border-[#283a59] p-3"
        >
          <label class="flex items-center gap-2 min-h-[44px] text-sm font-semibold">
            <input
              v-model="form.recordLedger"
              type="checkbox"
              class="h-4 w-4"
            />
            Registrar en mis cuentas
          </label>

          <template v-if="form.recordLedger">
            <label class="block space-y-1.5 text-xs font-semibold">
              <span>Cuenta</span>
              <select
                v-model="form.accountId"
                data-testid="settlement-account"
                class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm font-normal"
              >
                <option
                  v-for="account in accounts"
                  :key="account.id"
                  :value="account.id"
                >
                  {{ account.name }}
                </option>
              </select>
            </label>

            <label class="block space-y-1.5 text-xs font-semibold">
              <span>Categoría</span>
              <select
                v-model="form.categoryId"
                data-testid="settlement-category"
                class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm font-normal"
              >
                <option
                  v-for="category in expenseCategories"
                  :key="category.id"
                  :value="category.id"
                >
                  {{ category.name }}
                </option>
              </select>
            </label>
          </template>
        </div>

        <p
          v-if="localError || error"
          role="alert"
          class="rounded-xl bg-red-500/10 border border-red-500/30 p-2.5 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          {{ localError || error }}
        </p>

        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#283a59] text-sm font-semibold"
            @click="isOpen = false"
          >
            Cancelar
          </button>
          <button
            type="submit"
            class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-sm font-bold"
          >
            {{ title }}
          </button>
        </div>
      </form>
    </SharedExpensesDialog>
</template>
