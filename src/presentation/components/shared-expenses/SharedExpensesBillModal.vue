<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';

import SharedExpensesDialog from './SharedExpensesDialog.vue';
import { SUPPORTED_CURRENCIES } from '../../../core/services/CurrencyFormatter';
import { previewSplit } from '../../../core/services/SplitCalculator';
import SplitEditor from './SplitEditor.vue';
import { buildSplitState } from './compute';
import type {
  CreateSharedBillInput,
  HouseholdMember,
  SplitFormState,
} from '../../../core/entities/SharedExpense';

interface Props {
  open: boolean;
  members: HouseholdMember[];
  currentUserId: string;
  defaultCurrency?: string;
  error?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  defaultCurrency: 'USD',
  error: null,
});

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'submit', payload: CreateSharedBillInput): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

const form = reactive<{
  name: string;
  amount: number | null;
  currency: string;
}>({
  name: '',
  amount: null,
  currency: 'USD',
});

const splitState = ref<SplitFormState>({
  method: 'EQUAL',
  payerUserId: '',
  participants: [],
});
const localError = ref<string | null>(null);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    form.name = '';
    form.amount = null;
    form.currency = props.defaultCurrency || 'USD';
    splitState.value = buildSplitState(props.members, props.currentUserId);
    localError.value = null;
  },
  { immediate: true },
);

const preview = computed(() =>
  previewSplit(splitState.value, Number(form.amount) || 0),
);

function handleSubmit() {
  localError.value = null;
  const amount = Number(form.amount);
  if (!form.name.trim()) {
    localError.value = 'El nombre del gasto es requerido';
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    localError.value = 'El monto debe ser mayor a 0';
    return;
  }
  if (preview.value.validationMessage) {
    localError.value = preview.value.validationMessage;
    return;
  }

  emit('submit', {
    name: form.name.trim(),
    amount,
    currency: form.currency,
    splitMethod: splitState.value.method,
    payerUserId: splitState.value.payerUserId,
    participants: splitState.value.participants
      .filter((participant) => participant.selected)
      .map((participant) => ({
        userId: participant.userId,
        splitValue:
          splitState.value.method === 'EQUAL'
            ? null
            : participant.splitValue,
      })),
  });
}
</script>

<template>
  <SharedExpensesDialog :open="isOpen" title="Registrar gasto" @update:open="isOpen = $event">
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label class="sm:col-span-2 space-y-1.5 text-sm">
            <span class="font-semibold text-slate-700 dark:text-slate-200">
              Nombre
            </span>
            <input
              v-model="form.name"
              type="text"
              class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
            />
          </label>
          <label class="space-y-1.5 text-sm">
            <span class="font-semibold text-slate-700 dark:text-slate-200">
              Moneda
            </span>
            <select
              v-model="form.currency"
              class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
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
          <label class="sm:col-span-3 space-y-1.5 text-sm">
            <span class="font-semibold text-slate-700 dark:text-slate-200">
              Monto
            </span>
            <input
              v-model.number="form.amount"
              type="number"
              inputmode="decimal"
              step="0.01"
              class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
            />
          </label>
        </div>

        <SplitEditor
          v-model="splitState"
          :members="members"
          :total="Number(form.amount) || 0"
          :currency="form.currency"
          :current-user-id="currentUserId"
          :error="error"
        />

        <p
          v-if="localError"
          role="alert"
          class="rounded-xl bg-red-500/10 border border-red-500/30 p-2.5 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          {{ localError }}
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
            Registrar gasto
          </button>
        </div>
      </form>
    </SharedExpensesDialog>
</template>
