<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';

import SharedExpensesDialog from './SharedExpensesDialog.vue';
import type { RecurrenceFrequency } from '../../../core/entities/Subscription';
import { SUPPORTED_CURRENCIES } from '../../../core/services/CurrencyFormatter';
import { DateFormatter } from '../../../core/services/DateFormatter';
import { previewSplit } from '../../../core/services/SplitCalculator';
import SplitEditor from './SplitEditor.vue';
import { FREQUENCY_LABELS } from './labels';
import { buildSplitState, splitStateFromTemplate } from './compute';
import type {
  HouseholdMember,
  SharedBillTemplate,
  SharedBillTemplateInput,
  SplitFormState,
} from '../../../core/entities/SharedExpense';

interface Props {
  open: boolean;
  template?: SharedBillTemplate | null;
  members: HouseholdMember[];
  currentUserId: string;
  baseCurrency: string;
  error?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  template: null,
  error: null,
});

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'submit', payload: SharedBillTemplateInput): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

const frequencyOptions = Object.entries(FREQUENCY_LABELS) as Array<
  [RecurrenceFrequency, string]
>;

const form = reactive<{
  name: string;
  estimatedAmount: number | null;
  currency: string;
  frequency: RecurrenceFrequency;
  nextDueDate: string;
}>({
  name: '',
  estimatedAmount: null,
  currency: 'USD',
  frequency: 'MONTHLY',
  nextDueDate: '',
});

const splitState = ref<SplitFormState>({
  method: 'EQUAL',
  payerUserId: '',
  participants: [],
});
const localError = ref<string | null>(null);

watch(
  () => [props.open, props.template] as const,
  ([open]) => {
    if (!open) return;
    const template = props.template;
    form.name = template?.name ?? '';
    form.estimatedAmount = template?.estimatedAmount ?? null;
    form.currency =
      template?.currency ||
      (props.baseCurrency as string) ||
      'USD';
    form.frequency = template?.frequency ?? 'MONTHLY';
    form.nextDueDate = template
      ? template.nextDueDate.slice(0, 10)
      : DateFormatter.toInputDate();
    splitState.value = template
      ? splitStateFromTemplate(template, props.members)
      : buildSplitState(props.members, props.currentUserId);
    localError.value = null;
  },
  { immediate: true },
);

const preview = computed(() =>
  previewSplit(splitState.value, Number(form.estimatedAmount) || 0),
);

function handleSubmit() {
  localError.value = null;
  const amount = Number(form.estimatedAmount);
  if (!form.name.trim()) {
    localError.value = 'El nombre de la plantilla es requerido';
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    localError.value = 'El monto debe ser mayor a 0';
    return;
  }
  if (!form.nextDueDate) {
    localError.value = 'Selecciona el próximo vencimiento';
    return;
  }
  if (preview.value.validationMessage) {
    localError.value = preview.value.validationMessage;
    return;
  }

  emit('submit', {
    name: form.name.trim(),
    estimatedAmount: amount,
    currency: form.currency,
    frequency: form.frequency,
    nextDueDate: form.nextDueDate,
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
    :title="template ? 'Editar plantilla' : 'Nueva plantilla'"
    @update:open="isOpen = $event"
  >
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              Monto estimado
            </span>
            <input
              v-model.number="form.estimatedAmount"
              type="number"
              inputmode="decimal"
              step="0.01"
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
          <label class="space-y-1.5 text-sm">
            <span class="font-semibold text-slate-700 dark:text-slate-200">
              Frecuencia
            </span>
            <select
              v-model="form.frequency"
              class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
            >
              <option
                v-for="[value, label] in frequencyOptions"
                :key="value"
                :value="value"
              >
                {{ label }}
              </option>
            </select>
          </label>
          <label class="space-y-1.5 text-sm">
            <span class="font-semibold text-slate-700 dark:text-slate-200">
              Próximo vencimiento
            </span>
            <input
              v-model="form.nextDueDate"
              type="date"
              class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
            />
          </label>
        </div>

        <SplitEditor
          v-model="splitState"
          :members="members"
          :total="Number(form.estimatedAmount) || 0"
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
            Guardar plantilla
          </button>
        </div>
      </form>
    </SharedExpensesDialog>
</template>
