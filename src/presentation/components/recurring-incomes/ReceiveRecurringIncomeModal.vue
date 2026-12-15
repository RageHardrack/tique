<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';

import type { Account } from '../../../core/entities/Account';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import { DateFormatter } from '../../../core/services/DateFormatter';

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
    },
  ): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

const form = reactive<{
  accountId: string;
  receiptDate: string;
  receivedAmount: number | '';
  note: string;
}>({
  accountId: '',
  receiptDate: '',
  receivedAmount: '',
  note: '',
});

const errors = ref<string[]>([]);

watch(
  () => [props.open, props.income],
  ([open]) => {
    if (!open || !props.income) return;

    form.accountId = props.income.accountId;
    form.receiptDate = DateFormatter.toInputDate();
    form.receivedAmount = props.income.amount;
    form.note = `Cobro recurrente: ${props.income.name}`;
    errors.value = [];
  },
  { immediate: true },
);

function handleSubmit() {
  if (!props.income) return;

  const rawAmount = form.receivedAmount;
  const receivedAmount = rawAmount === '' ? Number.NaN : Number(rawAmount);

  if (!Number.isFinite(receivedAmount) || receivedAmount <= 0) {
    errors.value = ['El monto recibido debe ser mayor a 0.'];
    return;
  }

  errors.value = [];
  emit('receive', {
    id: props.income.id,
    receiptDate: form.receiptDate
      ? DateFormatter.toIsoString(form.receiptDate)
      : undefined,
    receivedAmount,
    accountId: form.accountId || undefined,
    note: form.note.trim() || undefined,
  });
  isOpen.value = false;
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
                @click="form.accountId = acc.id"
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
                <span v-if="income" class="text-slate-400 font-mono">
                  ({{ income.currency }})
                </span>
              </label>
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
            v-if="errors.length > 0"
            data-testid="receive-income-errors"
            role="alert"
            class="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium space-y-1"
          >
            <p v-for="issue in errors" :key="issue">{{ issue }}</p>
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
              class="flex-1 min-h-[44px] rounded-lg bg-emerald-600 text-white text-sm font-bold shadow-md cursor-pointer hover:bg-emerald-700 transition-colors"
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
