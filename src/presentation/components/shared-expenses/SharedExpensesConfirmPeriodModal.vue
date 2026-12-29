<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import SharedExpensesDialog from './SharedExpensesDialog.vue';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import { previewSplit } from '../../../core/services/SplitCalculator';
import SplitEditor from './SplitEditor.vue';
import { splitStateFromTemplate } from './compute';
import type {
  ConfirmSharedBillPeriodInput,
  HouseholdMember,
  SharedBillTemplate,
  SplitFormState,
} from '../../../core/entities/SharedExpense';

interface Props {
  open: boolean;
  template: SharedBillTemplate | null;
  members: HouseholdMember[];
  currentUserId: string;
  periodKey: string;
  error?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  error: null,
});

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'submit', payload: ConfirmSharedBillPeriodInput): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

const amount = ref<number | null>(null);
const splitState = ref<SplitFormState>({
  method: 'EQUAL',
  payerUserId: '',
  participants: [],
});
const localError = ref<string | null>(null);

watch(
  () => [props.open, props.template, props.members] as const,
  ([open]) => {
    if (!open || !props.template) return;
    amount.value = props.template.estimatedAmount;
    splitState.value = splitStateFromTemplate(props.template, props.members);
    localError.value = null;
  },
  { immediate: true },
);

const preview = computed(() =>
  previewSplit(splitState.value, Number(amount.value) || 0),
);

const formattedCurrency = computed(() =>
  props.template
    ? CurrencyFormatter.format(
        Number(amount.value) || 0,
        props.template.currency,
      )
    : '',
);

function handleSubmit() {
  if (!props.template) return;
  localError.value = null;
  const value = Number(amount.value);
  if (!Number.isFinite(value) || value <= 0) {
    localError.value = 'El monto debe ser mayor a 0';
    return;
  }
  if (preview.value.validationMessage) {
    localError.value = preview.value.validationMessage;
    return;
  }

  emit('submit', {
    periodKey: props.periodKey,
    amount: value,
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
  <SharedExpensesDialog
    :open="isOpen"
    title="Confirmar gasto del período"
    @update:open="isOpen = $event"
  >
      <form v-if="template" class="space-y-4" @submit.prevent="handleSubmit">
        <div class="space-y-1">
          <p class="text-sm font-bold text-slate-900 dark:text-white">
            {{ template.name }}
          </p>
          <p class="text-xs text-slate-500">
            {{ formattedCurrency }} · {{ periodKey }}
          </p>
        </div>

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

        <SplitEditor
          v-model="splitState"
          :members="members"
          :total="Number(amount) || 0"
          :currency="template.currency"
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
            Confirmar gasto del período
          </button>
        </div>
      </form>
    </SharedExpensesDialog>
</template>
