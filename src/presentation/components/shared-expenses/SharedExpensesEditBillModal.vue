<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import SharedExpensesDialog from './SharedExpensesDialog.vue';
import type { SharedBill } from '../../../core/entities/SharedExpense';

interface Props {
  open: boolean;
  bill: SharedBill | null;
  error?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  error: null,
});

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'submit', payload: { amount: number }): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

const amount = ref<number | null>(null);
const localError = ref<string | null>(null);

watch(
  () => [props.open, props.bill] as const,
  ([open]) => {
    if (!open) return;
    amount.value = props.bill?.amount ?? null;
    localError.value = null;
  },
  { immediate: true },
);

function handleSubmit() {
  localError.value = null;
  const value = Number(amount.value);
  if (!Number.isFinite(value) || value <= 0) {
    localError.value = 'El monto debe ser mayor a 0';
    return;
  }
  emit('submit', { amount: value });
}
</script>

<template>
  <SharedExpensesDialog :open="isOpen" title="Editar monto" @update:open="isOpen = $event">
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <label class="block space-y-1.5 text-sm">
          <span class="font-semibold text-slate-700 dark:text-slate-200">
            Monto
          </span>
          <input
            v-model.number="amount"
            type="number"
            inputmode="decimal"
            step="0.01"
            class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
          />
        </label>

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
            Editar monto
          </button>
        </div>
      </form>
    </SharedExpensesDialog>
</template>
