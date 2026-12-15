<script setup lang="ts">
import { computed, ref } from 'vue';

import type {
  Account,
  SupportedCurrency,
} from '../../../core/entities/Account';
import type { Category } from '../../../core/entities/Category';
import type {
  RecurringIncome,
  RecurringIncomeInput,
} from '../../../core/entities/RecurringIncome';
import { RecurringIncomeService } from '../../../core/services/RecurringIncomeService';
import { useAuthStore } from '../../store/auth';
import { useExchangeRateStore } from '../../store/exchange-rates';
import RecurringIncomeModal from './RecurringIncomeModal.vue';

interface Props {
  recurringIncomes: RecurringIncome[];
  accounts: Account[];
  categories: Category[];
  baseCurrency: SupportedCurrency;
  isLoading?: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'create', payload: RecurringIncomeInput): void;
  (e: 'update', id: string, payload: RecurringIncomeInput): void;
  (e: 'receive', id: string): void;
  (e: 'delete', id: string): void;
}>();

const rateStore = useExchangeRateStore();
const authStore = useAuthStore();

const isModalOpen = ref(false);
const editingIncome = ref<RecurringIncome | null>(null);

const displayItems = computed(() =>
  RecurringIncomeService.buildDisplayItems({
    incomes: props.recurringIncomes,
    accounts: props.accounts,
    categories: props.categories,
    baseCurrency: props.baseCurrency,
    convertFn: (amount, from, to) => rateStore.convert(amount, from, to),
    timezone: authStore.user?.timezone ?? null,
  }),
);

function handleOpenCreate() {
  editingIncome.value = null;
  isModalOpen.value = true;
}

function handleEdit(income: RecurringIncome) {
  editingIncome.value = income;
  isModalOpen.value = true;
}
</script>

<template>
  <section class="space-y-4">
    <header
      class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div>
        <h2
          class="text-xl font-black text-[#2B4162] dark:text-[#E0DDCF] tracking-tight"
        >
          Ingresos recurrentes
        </h2>
        <p class="text-sm text-slate-500 dark:text-[#4D7EA8]">
          Declara los ingresos que esperas cada periodo y registra cada cobro
          real.
        </p>
      </div>

      <UButton
        color="primary"
        icon="i-heroicons-plus-circle"
        data-testid="recurring-income-new"
        :disabled="accounts.length === 0"
        @click="handleOpenCreate"
      >
        Nuevo ingreso recurrente
      </UButton>
    </header>

    <!-- Empty State -->
    <div
      v-if="displayItems.length === 0"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/50 p-10 text-center space-y-3 shadow-sm"
    >
      <div
        class="rounded-full bg-slate-100 dark:bg-[#0f1523] border border-slate-200 dark:border-[#283a59] p-3 text-emerald-600 dark:text-emerald-400"
      >
        <UIcon name="i-heroicons-arrow-trending-up" class="h-8 w-8" />
      </div>
      <div class="space-y-1">
        <h3 class="text-base font-bold text-slate-900 dark:text-[#f1f5f9]">
          Aún no tienes ingresos recurrentes
        </h3>
        <p class="text-sm text-slate-500 dark:text-[#94a3b8] max-w-sm">
          Registra tu sueldo, alquileres o freelance para planificar el mes
          antes de que entre el dinero.
        </p>
      </div>
      <UButton
        v-if="accounts.length > 0"
        color="primary"
        variant="subtle"
        icon="i-heroicons-plus"
        @click="handleOpenCreate"
      >
        Registrar primer ingreso
      </UButton>
    </div>

    <!-- Recurring Incomes Grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      <div
        v-for="item in displayItems"
        :key="item.income.id"
        class="rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-5 shadow-sm dark:shadow-lg dark:shadow-black/20 flex flex-col justify-between space-y-4"
      >
        <div>
          <!-- Header -->
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div
                class="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-[#283a59] bg-slate-100 dark:bg-[#0f1523]"
              >
                <UIcon
                  :name="item.categoryIcon"
                  class="h-5 w-5"
                  :style="{ color: item.categoryColor }"
                />
              </div>
              <div>
                <h4
                  class="font-bold text-sm text-slate-900 dark:text-[#f1f5f9]"
                >
                  {{ item.income.name }}
                </h4>
                <p class="text-xs text-slate-500 dark:text-[#94a3b8]">
                  {{ item.accountName }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-1">
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-heroicons-pencil-square"
                :data-testid="`recurring-income-edit-${item.income.id}`"
                aria-label="Editar ingreso recurrente"
                class="text-slate-400 hover:text-primary-500"
                @click="handleEdit(item.income)"
              />
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-heroicons-trash"
                :data-testid="`recurring-income-delete-${item.income.id}`"
                aria-label="Eliminar ingreso recurrente"
                class="text-slate-400 hover:text-rose-500"
                @click="emit('delete', item.income.id)"
              />
            </div>
          </div>

          <!-- Amount, kind and frequency -->
          <div class="mt-3 flex items-center justify-between gap-2">
            <div>
              <div class="flex items-baseline gap-1">
                <span class="text-lg font-black text-slate-900 dark:text-white">
                  {{ item.formattedAmount }}
                </span>
                <span
                  class="text-xs font-semibold text-slate-500 dark:text-slate-400"
                >
                  {{ item.frequencyLabel }}
                </span>
              </div>
              <p
                v-if="item.formattedConvertedAmount"
                class="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5"
              >
                ≈ {{ item.formattedConvertedAmount }}
              </p>
            </div>

            <div class="flex flex-col items-end gap-1">
              <UBadge
                :data-testid="`recurring-income-badge-${item.income.id}`"
                :color="item.income.isEstimated ? 'warning' : 'success'"
                variant="subtle"
                size="xs"
                class="font-bold"
              >
                {{ item.amountKindLabel }}
              </UBadge>
              <span
                class="text-[11px] font-semibold text-slate-500 dark:text-slate-400"
              >
                {{ item.urgencyBadgeText }}
              </span>
            </div>
          </div>
        </div>

        <!-- Action Footer -->
        <div
          class="pt-3 border-t border-slate-100 dark:border-[#283a59]/60 flex items-center justify-between gap-2"
        >
          <div class="text-xs text-slate-500 dark:text-[#94a3b8]">
            Próximo cobro:
            <strong class="text-slate-900 dark:text-[#cbd5e1]">{{
              item.formattedDueDate
            }}</strong>
          </div>

          <UButton
            color="primary"
            variant="soft"
            size="xs"
            icon="i-heroicons-check-circle"
            :data-testid="`recurring-income-receive-${item.income.id}`"
            class="min-h-[36px]"
            @click="emit('receive', item.income.id)"
          >
            Registrar cobro
          </UButton>
        </div>
      </div>
    </div>

    <!-- Create/Edit Modal -->
    <RecurringIncomeModal
      v-model:open="isModalOpen"
      :income="editingIncome"
      :accounts="accounts"
      :categories="categories"
      :base-currency="baseCurrency"
      @create="emit('create', $event)"
      @update="(id, payload) => emit('update', id, payload)"
    />
  </section>
</template>
