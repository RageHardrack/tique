<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';

import { useAuthStore } from '../../store/auth';
import { useTaxStore } from '../../store/tax.store';
import { useConfirm } from '../../composables/useConfirm';
import { useTransactionStore } from '../../store/transactions';
import type { Category } from '../../../core/entities/Category';
import { DateFormatter } from '../../../core/services/DateFormatter';
import { useRecurringIncomeStore } from '../../store/recurring-incomes';
import type { RecurrenceFrequency } from '../../../core/entities/Subscription';
import { SunatProfilePolicy } from '../../../core/services/SunatProfilePolicy';
import { SUPPORTED_CURRENCIES } from '../../../core/services/CurrencyFormatter';
import { SunatHistoryService } from '../../../core/services/SunatHistoryService';
import { TaxWithholdingService } from '../../../core/services/TaxWithholdingService';
import type {
  Account,
  SupportedCurrency,
} from '../../../core/entities/Account';
import { RecurringIncomeService } from '../../../core/services/RecurringIncomeService';
import {
  LIMA_TIME_ZONE,
  ZonedCalendar,
} from '../../../core/services/ZonedCalendar';
import type {
  RecurringIncomeTaxCategory,
  RecurringIncome,
  RecurringIncomeInput,
} from '../../../core/entities/RecurringIncome';

interface Props {
  open: boolean;
  income?: RecurringIncome | null;
  accounts: Account[];
  categories: Category[];
  baseCurrency: SupportedCurrency;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'create', payload: RecurringIncomeInput): void;
  (e: 'update', id: string, payload: RecurringIncomeInput): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

const authStore = useAuthStore();
const taxStore = useTaxStore();
const transactionStore = useTransactionStore();
const recurringIncomeStore = useRecurringIncomeStore();
const { confirm: confirmDialog } = useConfirm();

const FREQUENCY_OPTIONS: { value: RecurrenceFrequency; label: string }[] = [
  { value: 'WEEKLY', label: 'Semanal (cada 7 días)' },
  { value: 'BIWEEKLY', label: 'Quincenal (cada 14 días)' },
  { value: 'MONTHLY', label: 'Mensual (cada mes)' },
  { value: 'BIMONTHLY', label: 'Bimestral (cada 2 meses)' },
  { value: 'QUARTERLY', label: 'Trimestral (cada 3 meses)' },
  { value: 'SEMIANNUAL', label: 'Semestral (cada 6 meses)' },
  { value: 'YEARLY', label: 'Anual (cada año)' },
  { value: 'CUSTOM', label: 'Personalizado (en días)' },
];

const REGIME_OPTIONS: {
  value: RecurringIncomeTaxCategory;
  label: string;
}[] = [
  { value: 'NONE', label: TaxWithholdingService.formatRegimeLabel('NONE') },
  {
    value: 'FOURTH_CATEGORY_INCOME',
    label: TaxWithholdingService.formatRegimeLabel('FOURTH_CATEGORY_INCOME'),
  },
  {
    value: 'FIFTH_CATEGORY_INCOME',
    label: TaxWithholdingService.formatRegimeLabel('FIFTH_CATEGORY_INCOME'),
  },
];

const form = reactive<{
  name: string;
  accountId: string;
  categoryId: string;
  amount: number | '';
  isEstimated: boolean;
  currency: SupportedCurrency;
  frequency: RecurrenceFrequency;
  customIntervalDays: number | '';
  nextDueDate: string;
  taxCategory: RecurringIncomeTaxCategory;
}>({
  name: '',
  accountId: '',
  categoryId: '',
  amount: '',
  isEstimated: false,
  currency: 'USD',
  frequency: 'MONTHLY',
  customIntervalDays: '',
  nextDueDate: '',
  taxCategory: 'NONE',
});

const errors = ref<string[]>([]);
const isApplying = ref(false);
const applyMessage = ref<string | null>(null);
const isSunatActive = computed(() =>
  SunatProfilePolicy.isActive(authStore.user),
);

const incomeCategories = computed(() =>
  RecurringIncomeService.filterIncomeCategories(props.categories),
);

watch(
  () => [props.open, props.income],
  ([open]) => {
    if (!open) return;

    form.name = props.income?.name ?? '';
    form.accountId = props.income?.accountId ?? props.accounts[0]?.id ?? '';
    const initialCategoryId = props.income
      ? (props.income.categoryId ?? '')
      : (incomeCategories.value[0]?.id ?? '');
    form.categoryId = initialCategoryId;
    const initialCategory = props.categories.find(
      (category) => category.id === initialCategoryId,
    );
    form.taxCategory = props.income
      ? (props.income.taxCategory ?? 'NONE')
      : SunatHistoryService.regimeForCategory(initialCategory);
    form.amount = props.income ? props.income.amount : '';
    form.isEstimated = props.income?.isEstimated ?? false;
    form.currency =
      (props.income?.currency as SupportedCurrency) ?? props.baseCurrency;
    form.frequency = props.income?.frequency ?? 'MONTHLY';
    form.customIntervalDays = props.income?.customIntervalDays ?? '';
    form.nextDueDate = props.income
      ? DateFormatter.toInputDate(props.income.nextDueDate)
      : DateFormatter.toInputDate();
    errors.value = [];
    applyMessage.value = null;
    isApplying.value = false;
  },
  { immediate: true },
);

function selectCategory(categoryId: string) {
  form.categoryId = categoryId;
  const category = props.categories.find((row) => row.id === categoryId);
  form.taxCategory = SunatHistoryService.regimeForCategory(category);
}

function currentLimaFiscalYear(): number {
  return ZonedCalendar.monthKey(new Date(), LIMA_TIME_ZONE).year;
}

async function handleApplyTaxCategory() {
  if (!isSunatActive.value) return;
  if (!props.income?.id || !authStore.user?.id) return;

  // A direct visit may not have loaded the movements yet: load them before
  // computing the confirmation count.
  isApplying.value = true;
  try {
    await transactionStore.fetchTransactions(authStore.user.id);
  } finally {
    isApplying.value = false;
  }

  const year = currentLimaFiscalYear();
  const count = SunatHistoryService.countLinkedReceiptsInYear({
    transactions: transactionStore.transactions,
    recurringIncomeId: props.income.id,
    year,
  });
  const regime = props.income.taxCategory ?? form.taxCategory;
  const confirmed = await confirmDialog({
    message: `Se actualizará el régimen de ${count} cobros del año ${year} a «${TaxWithholdingService.formatRegimeLabel(regime)}». ¿Continuar?`,
    confirmText: 'Aplicar',
  });
  if (!confirmed) return;

  isApplying.value = true;
  applyMessage.value = null;
  errors.value = [];
  try {
    const result = await recurringIncomeStore.applyTaxCategory(props.income.id);
    applyMessage.value =
      result.updated === 0
        ? 'No se actualizó ningún cobro'
        : `Se actualizaron ${result.updated} cobros de ${year}`;
    await Promise.all([
      transactionStore.fetchTransactions(authStore.user.id),
      taxStore.fetchProjection(authStore.user.id),
    ]);
  } catch (err: unknown) {
    errors.value = [
      (err as Error).message || 'Error al aplicar régimen a los cobros',
    ];
  } finally {
    isApplying.value = false;
  }
}

function buildInput(): RecurringIncomeInput {
  const rawAmount = form.amount;
  const amount = rawAmount === '' ? Number.NaN : Number(rawAmount);
  const rawDays = form.customIntervalDays;
  const customIntervalDays =
    form.frequency === 'CUSTOM' && rawDays !== '' ? Number(rawDays) : null;

  const input: RecurringIncomeInput = {
    accountId: form.accountId,
    categoryId: form.categoryId || null,
    name: form.name.trim(),
    amount,
    isEstimated: form.isEstimated,
    currency: form.currency,
    frequency: form.frequency,
    customIntervalDays,
    nextDueDate: form.nextDueDate,
  };
  if (isSunatActive.value) {
    input.taxCategory = form.taxCategory;
  }
  return input;
}

function handleSubmit() {
  const input = buildInput();
  const issues = RecurringIncomeService.validate(input);

  if (issues.length > 0) {
    errors.value = issues;
    return;
  }

  errors.value = [];
  if (props.income?.id) {
    emit('update', props.income.id, input);
  } else {
    emit('create', input);
  }
  isOpen.value = false;
}
</script>

<template>
  <UModal v-model:open="isOpen" :dismissible="false">
    <template #content>
      <div
        data-testid="recurring-income-form"
        class="p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto bg-white dark:bg-[#162032] text-slate-900 dark:text-[#f1f5f9]"
      >
        <header
          class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#283a59]/60"
        >
          <div class="flex items-center gap-2.5">
            <div
              class="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
            >
              <UIcon name="i-heroicons-arrow-trending-up" class="h-5 w-5" />
            </div>
            <div>
              <h3 class="text-base font-bold">
                {{
                  income
                    ? 'Editar ingreso recurrente'
                    : 'Nuevo ingreso recurrente'
                }}
              </h3>
              <p class="text-xs text-slate-500 dark:text-[#94a3b8]">
                Declara cuánto esperas cobrar y cada cuánto.
              </p>
            </div>
          </div>
          <UButton
            data-testid="recurring-income-close"
            color="neutral"
            variant="ghost"
            icon="i-heroicons-x-mark"
            aria-label="Cerrar"
            class="min-h-[40px] min-w-[40px]"
            @click="isOpen = false"
          />
        </header>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div class="space-y-1">
            <label
              class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Nombre
            </label>
            <input
              id="recurring-income-name"
              v-model="form.name"
              data-testid="recurring-income-name"
              type="text"
              placeholder="Ej: Sueldo, Freelance, Alquiler"
              class="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
            />
          </div>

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
                :data-testid="`recurring-income-account-${acc.id}`"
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

          <div class="space-y-1">
            <span
              class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Categoría (Opcional)
            </span>
            <div
              data-testid="recurring-income-categories"
              class="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1 border border-slate-100 dark:border-slate-800/80 rounded-xl"
            >
              <button
                type="button"
                data-testid="recurring-income-category-none"
                class="px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-all cursor-pointer min-h-[40px] flex items-center gap-1.5"
                :class="[
                  form.categoryId === ''
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300',
                ]"
                @click="selectCategory('')"
              >
                Sin categoría
              </button>
              <button
                v-for="cat in incomeCategories"
                :key="cat.id"
                :data-testid="`recurring-income-category-${cat.id}`"
                type="button"
                class="px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-all cursor-pointer min-h-[40px] truncate flex items-center gap-1.5"
                :class="[
                  form.categoryId === cat.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300',
                ]"
                @click="selectCategory(cat.id)"
              >
                <span
                  v-if="cat.color"
                  class="w-2 h-2 rounded-full inline-block shrink-0"
                  :style="{ backgroundColor: cat.color }"
                />
                <span class="truncate">{{ cat.name }}</span>
              </button>
            </div>
          </div>

          <div v-if="isSunatActive" class="space-y-1">
            <label
              for="recurring-income-regime"
              class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Régimen SUNAT (opcional)
            </label>
            <select
              id="recurring-income-regime"
              v-model="form.taxCategory"
              data-testid="recurring-income-regime"
              class="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
            >
              <option
                v-for="option in REGIME_OPTIONS"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">
              Se hereda de la categoría y puedes cambiarlo.
            </p>
          </div>

          <div
            v-if="isSunatActive && income?.id && authStore.user?.id"
            class="space-y-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0f1523]/60"
          >
            <button
              type="button"
              data-testid="recurring-income-apply-tax-category"
              :disabled="isApplying"
              class="w-full min-h-[44px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-500/20 transition-colors disabled:opacity-60"
              @click="handleApplyTaxCategory"
            >
              Aplicar a cobros de este año
            </button>
            <p
              v-if="applyMessage"
              data-testid="recurring-income-apply-message"
              role="status"
              class="text-xs font-semibold text-emerald-700 dark:text-emerald-300"
            >
              {{ applyMessage }}
            </p>
          </div>

          <div class="space-y-1">
            <span
              class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Tipo de monto
            </span>
            <div
              class="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80"
            >
              <button
                type="button"
                data-testid="recurring-income-kind-fixed"
                :aria-pressed="!form.isEstimated"
                class="py-2.5 px-1 text-xs font-bold rounded-lg transition-all cursor-pointer min-h-[44px]"
                :class="[
                  !form.isEstimated
                    ? 'bg-white dark:bg-[#0B0F19] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400',
                ]"
                @click="form.isEstimated = false"
              >
                Monto fijo
              </button>
              <button
                type="button"
                data-testid="recurring-income-kind-estimated"
                :aria-pressed="form.isEstimated"
                class="py-2.5 px-1 text-xs font-bold rounded-lg transition-all cursor-pointer min-h-[44px]"
                :class="[
                  form.isEstimated
                    ? 'bg-white dark:bg-[#0B0F19] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400',
                ]"
                @click="form.isEstimated = true"
              >
                Monto estimado
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="space-y-1 sm:col-span-2">
              <label
                class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Monto recurrente
              </label>
              <input
                id="recurring-income-amount"
                v-model.number="form.amount"
                data-testid="recurring-income-amount"
                type="number"
                inputmode="decimal"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                class="w-full px-3 py-2.5 text-base font-bold rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[48px] font-mono"
              />
            </div>

            <div class="space-y-1">
              <label
                class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Moneda
              </label>
              <select
                id="recurring-income-currency"
                v-model="form.currency"
                data-testid="recurring-income-currency"
                class="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
              >
                <option
                  v-for="currency in SUPPORTED_CURRENCIES"
                  :key="currency.code"
                  :value="currency.code"
                >
                  {{ currency.code }}
                </option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label
                class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Frecuencia
              </label>
              <select
                id="recurring-income-frequency"
                v-model="form.frequency"
                data-testid="recurring-income-frequency"
                class="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
              >
                <option
                  v-for="option in FREQUENCY_OPTIONS"
                  :key="option.value"
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
            </div>

            <div class="space-y-1">
              <label
                class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Próximo cobro
              </label>
              <input
                id="recurring-income-next-due-date"
                v-model="form.nextDueDate"
                data-testid="recurring-income-next-due-date"
                type="date"
                class="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
              />
            </div>
          </div>

          <div v-if="form.frequency === 'CUSTOM'" class="space-y-1">
            <label
              class="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Intervalo personalizado (días)
            </label>
            <input
              id="recurring-income-custom-days"
              v-model.number="form.customIntervalDays"
              data-testid="recurring-income-custom-days"
              type="number"
              min="1"
              inputmode="numeric"
              placeholder="Ej. 45"
              class="w-full px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]"
            />
          </div>

          <div
            v-if="errors.length > 0"
            data-testid="recurring-income-errors"
            role="alert"
            class="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium space-y-1"
          >
            <p v-for="issue in errors" :key="issue">{{ issue }}</p>
          </div>

          <div
            class="pt-2 flex items-center gap-2 border-t border-slate-100 dark:border-[#283a59]/60"
          >
            <UButton
              data-testid="recurring-income-cancel"
              color="neutral"
              variant="ghost"
              class="min-h-[44px] flex-1 font-semibold justify-center"
              @click="isOpen = false"
            >
              Cancelar
            </UButton>
            <button
              data-testid="recurring-income-submit"
              type="button"
              class="flex-1 min-h-[44px] rounded-lg bg-emerald-600 text-white text-sm font-bold shadow-md cursor-pointer hover:bg-emerald-700 transition-colors"
              @click="handleSubmit"
            >
              {{ income ? 'Guardar cambios' : 'Crear ingreso' }}
            </button>
          </div>
        </form>
      </div>
    </template>
  </UModal>
</template>
