<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import type { Loan } from '../../../core/entities/Loan';
import type { Budget } from '../../../core/entities/Budget';
import type { SavingsGoal } from '../../../core/entities/Goal';
import type { Category } from '../../../core/entities/Category';
import { ZonedCalendar } from '../../../core/services/ZonedCalendar';
import type { Transaction } from '../../../core/entities/Transaction';
import type { Subscription } from '../../../core/entities/Subscription';
import { useCurrentMonthKey } from '../../composables/useCurrentMonthKey';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';
import type {
  Account,
  SupportedCurrency,
} from '../../../core/entities/Account';
import {
  MonthlyPlanService,
  type PlanLine,
} from '../../../core/services/MonthlyPlanService';
import {
  DEFAULT_EXCHANGE_RATES,
  type ExchangeRates,
} from '../../../core/services/CurrencyConverter';

interface Props {
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  subscriptions: Subscription[];
  recurringIncomes: RecurringIncome[];
  goals: SavingsGoal[];
  loans: Loan[];
  accounts: Account[];
  accountsCurrencyMap: Record<string, string>;
  baseCurrency: SupportedCurrency;
  convertFn: (
    amount: number,
    fromCurrency: string,
    toCurrency: SupportedCurrency,
  ) => number;
  /** Live rate table of the exchange-rates store; conversion of actual rows uses it. */
  exchangeRates?: ExchangeRates;
}

const props = withDefaults(defineProps<Props>(), {
  exchangeRates: () => ({ ...DEFAULT_EXCHANGE_RATES }),
});

const { month, timezone } = useCurrentMonthKey();
const selectedYear = ref(month.value.year);
const selectedMonth = ref(month.value.month);

watch(month, (next, previous) => {
  const wasTrackingCurrentMonth =
    selectedYear.value === previous.year &&
    selectedMonth.value === previous.month;

  if (wasTrackingCurrentMonth) {
    selectedYear.value = next.year;
    selectedMonth.value = next.month;
  }
});

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Setiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const isCurrentMonth = computed(
  () =>
    selectedYear.value === month.value.year &&
    selectedMonth.value === month.value.month,
);

const planParams = computed(() => ({
  year: selectedYear.value,
  month: selectedMonth.value,
  timezone: timezone.value,
  baseCurrency: props.baseCurrency,
  accountsCurrencyMap: props.accountsCurrencyMap,
  convertFn: props.convertFn,
  exchangeRates: props.exchangeRates,
  transactions: props.transactions,
  accounts: props.accounts,
  categories: props.categories,
  budgets: props.budgets,
  subscriptions: props.subscriptions,
  recurringIncomes: props.recurringIncomes,
  goals: props.goals,
  loans: props.loans,
}));

const report = computed(() => MonthlyPlanService.calculate(planParams.value));
const sources = computed(() =>
  MonthlyPlanService.categorySources(planParams.value),
);

const accountsMap = computed(() => {
  const map: Record<string, Account> = {};
  props.accounts.forEach((account) => {
    map[account.id] = account;
  });
  return map;
});

const goalsMap = computed(() => {
  const map: Record<string, SavingsGoal> = {};
  props.goals.forEach((goal) => {
    map[goal.id] = goal;
  });
  return map;
});

function prevMonth(): void {
  // D10: the selector offers the current month onward only.
  if (isCurrentMonth.value) return;

  if (selectedMonth.value === 1) {
    selectedMonth.value = 12;
    selectedYear.value -= 1;
  } else {
    selectedMonth.value -= 1;
  }
}

function nextMonth(): void {
  if (selectedMonth.value === 12) {
    selectedMonth.value = 1;
    selectedYear.value += 1;
  } else {
    selectedMonth.value += 1;
  }
}

function goToCurrentMonth(): void {
  selectedYear.value = month.value.year;
  selectedMonth.value = month.value.month;
}

function formatMoney(amount: number): string {
  return CurrencyFormatter.format(amount, props.baseCurrency);
}

function formatDeviation(deviation: number | null): string {
  return deviation === null ? '—' : formatMoney(deviation);
}

function deviationClass(
  deviation: number | null,
  kind: 'INCOME' | 'EXPENSE',
): string {
  if (deviation === null) return 'text-slate-500 dark:text-slate-400';
  const good = kind === 'INCOME' ? deviation >= 0 : deviation <= 0;
  return good
    ? 'text-emerald-600 dark:text-emerald-400'
    : 'text-rose-600 dark:text-rose-400';
}

function budgetFor(key: string): number {
  return sources.value.budgetByCategory[key] ?? 0;
}

function subscriptionsFor(line: PlanLine): number {
  return (
    sources.value.subscriptionsByCategory[line.key] ??
    (line.key === '__uncategorized__' ? line.planned : 0)
  );
}

function cardDueDayLabel(line: PlanLine): string {
  const account = accountsMap.value[line.key];
  const dueDay = account?.paymentDueDay ?? null;
  return dueDay === null ? 'Día de pago no configurado' : `Día ${dueDay}`;
}

function goalCaption(goalId: string): string | null {
  const goal = goalsMap.value[goalId];
  if (!goal) return null;
  if (goal.isCompleted) return 'Cumplida';
  if (!goal.targetDate) return 'Sin fecha';

  const targetKey = ZonedCalendar.dayKey(goal.targetDate, timezone.value);
  if (targetKey.length >= 7) {
    const targetYear = Number(targetKey.slice(0, 4));
    const targetMonth = Number(targetKey.slice(5, 7));
    const monthDelta =
      (targetYear - selectedYear.value) * 12 +
      (targetMonth - selectedMonth.value);

    if (monthDelta < 0) return 'Fecha vencida';
  }

  return null;
}
</script>

<template>
  <div class="space-y-6">
    <!-- Month Navigation Header -->
    <div
      class="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white/50 p-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/50"
    >
      <div>
        <h3
          class="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white"
        >
          <UIcon
            name="i-heroicons-calendar-days"
            class="h-5 w-5 text-emerald-500"
          />
          Plan del mes — {{ MONTH_NAMES[selectedMonth - 1] }} {{ selectedYear }}
        </h3>
        <p class="text-xs text-slate-500 dark:text-slate-400">
          Ingresos, gastos fijos y presupuestos frente a lo real, en
          {{ baseCurrency }}.
        </p>
      </div>

      <div
        class="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800/80"
      >
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Mes anterior"
          :disabled="isCurrentMonth"
          @click="prevMonth"
        >
          Mes anterior
        </UButton>
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Mes actual"
          :disabled="isCurrentMonth"
          @click="goToCurrentMonth"
        >
          Mes actual
        </UButton>
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Mes siguiente"
          @click="nextMonth"
        >
          Mes siguiente
        </UButton>
      </div>
    </div>

    <!-- Summary -->
    <div
      class="rounded-2xl border p-5"
      :class="
        report.summary.isDeficit
          ? 'border-rose-500/30 bg-rose-500/5'
          : 'border-emerald-500/30 bg-emerald-500/5'
      "
    >
      <div
        class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <span
            class="text-xs font-semibold uppercase tracking-wider"
            :class="
              report.summary.isDeficit
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            "
          >
            {{
              report.summary.isDeficit
                ? 'Déficit del mes'
                : 'Libre para imprevistos'
            }}
          </span>
          <div
            class="text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white"
          >
            {{ formatMoney(report.summary.freeForUnforeseen) }}
          </div>
        </div>

        <dl class="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:text-right">
          <dt class="text-slate-500 dark:text-slate-400">Ingresos esperados</dt>
          <dd class="font-semibold text-slate-900 dark:text-white">
            {{ formatMoney(report.summary.expectedIncome) }}
          </dd>
          <dt class="text-slate-500 dark:text-slate-400">
            Gastos fijos y presupuestos
          </dt>
          <dd class="font-semibold text-slate-900 dark:text-white">
            {{ formatMoney(report.summary.fixedAndBudgeted) }}
          </dd>
          <dt class="text-slate-500 dark:text-slate-400">
            Cuotas de préstamos
          </dt>
          <dd class="font-semibold text-slate-900 dark:text-white">
            {{ formatMoney(report.summary.loanInstallments) }}
          </dd>
          <dt class="text-slate-500 dark:text-slate-400">Ahorro planificado</dt>
          <dd class="font-semibold text-slate-900 dark:text-white">
            {{ formatMoney(report.summary.plannedSavings) }}
          </dd>
        </dl>
      </div>
    </div>

    <!-- Section 1: Expected income -->
    <section
      class="space-y-3 rounded-2xl border border-slate-200 bg-white/50 p-5 dark:border-slate-800 dark:bg-slate-900/50"
    >
      <h4 class="text-sm font-bold text-slate-900 dark:text-white">
        Ingresos esperados
      </h4>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[520px] text-left text-xs">
          <thead class="text-slate-500 dark:text-slate-400">
            <tr>
              <th class="pb-2 font-semibold">Ingreso</th>
              <th class="pb-2 font-semibold">Planificado</th>
              <th class="pb-2 font-semibold">Real</th>
              <th class="pb-2 font-semibold">Diferencia</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="line in report.expectedIncome.lines" :key="line.key">
              <td class="py-2 font-medium text-slate-900 dark:text-slate-100">
                {{ line.label }}
                <UBadge
                  v-if="line.isEstimated"
                  color="warning"
                  variant="subtle"
                  size="xs"
                  class="ml-1 font-bold"
                >
                  Estimado
                </UBadge>
                <span
                  v-if="line.occurrences > 1"
                  class="ml-1 text-[11px] text-slate-500 dark:text-slate-400"
                >
                  ×{{ line.occurrences }}
                </span>
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.planned) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.actual ?? 0) }}
              </td>
              <td
                class="py-2 font-semibold"
                :class="deviationClass(line.deviation, 'INCOME')"
              >
                {{ formatDeviation(line.deviation) }}
              </td>
            </tr>
            <tr class="font-bold">
              <td class="py-2 text-slate-900 dark:text-white">Total</td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.expectedIncome.totalPlanned) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.expectedIncome.totalActual ?? 0) }}
              </td>
              <td
                class="py-2"
                :class="
                  deviationClass(report.expectedIncome.totalDeviation, 'INCOME')
                "
              >
                {{ formatDeviation(report.expectedIncome.totalDeviation) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Section 2: Fixed expenses and budgets -->
    <section
      class="space-y-3 rounded-2xl border border-slate-200 bg-white/50 p-5 dark:border-slate-800 dark:bg-slate-900/50"
    >
      <h4 class="text-sm font-bold text-slate-900 dark:text-white">
        Gastos fijos y presupuestos
      </h4>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[680px] text-left text-xs">
          <thead class="text-slate-500 dark:text-slate-400">
            <tr>
              <th class="pb-2 font-semibold">Categoría</th>
              <th class="pb-2 font-semibold">Presupuesto</th>
              <th class="pb-2 font-semibold">Suscripciones</th>
              <th class="pb-2 font-semibold">Planificado</th>
              <th class="pb-2 font-semibold">Real</th>
              <th class="pb-2 font-semibold">Diferencia</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr
              v-for="line in report.categoryCommitments.lines"
              :key="line.key"
            >
              <td class="py-2 font-medium text-slate-900 dark:text-slate-100">
                {{ line.label }}
                <p
                  v-if="line.warning === 'SUBSCRIPTIONS_EXCEED_BUDGET'"
                  class="text-[11px] font-semibold text-amber-600 dark:text-amber-400"
                >
                  Las suscripciones de esta categoría superan el presupuesto
                </p>
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(budgetFor(line.key)) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(subscriptionsFor(line)) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.planned) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.actual ?? 0) }}
              </td>
              <td
                class="py-2 font-semibold"
                :class="deviationClass(line.deviation, 'EXPENSE')"
              >
                {{ formatDeviation(line.deviation) }}
              </td>
            </tr>
            <tr class="font-bold">
              <td class="py-2 text-slate-900 dark:text-white">Total</td>
              <td class="py-2"></td>
              <td class="py-2"></td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.categoryCommitments.totalPlanned) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.categoryCommitments.totalActual ?? 0) }}
              </td>
              <td
                class="py-2"
                :class="
                  deviationClass(
                    report.categoryCommitments.totalDeviation,
                    'EXPENSE',
                  )
                "
              >
                {{ formatDeviation(report.categoryCommitments.totalDeviation) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Section 3: Loan installments -->
    <section
      class="space-y-3 rounded-2xl border border-slate-200 bg-white/50 p-5 dark:border-slate-800 dark:bg-slate-900/50"
    >
      <h4 class="text-sm font-bold text-slate-900 dark:text-white">
        Cuotas de préstamos
      </h4>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[480px] text-left text-xs">
          <thead class="text-slate-500 dark:text-slate-400">
            <tr>
              <th class="pb-2 font-semibold">Préstamo</th>
              <th class="pb-2 font-semibold">Planificado</th>
              <th class="pb-2 font-semibold">Real</th>
              <th class="pb-2 font-semibold">Diferencia</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="line in report.loanInstallments.lines" :key="line.key">
              <td class="py-2 font-medium text-slate-900 dark:text-slate-100">
                {{ line.label }}
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.planned) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.actual ?? 0) }}
              </td>
              <td
                class="py-2 font-semibold"
                :class="deviationClass(line.deviation, 'EXPENSE')"
              >
                {{ formatDeviation(line.deviation) }}
              </td>
            </tr>
            <tr class="font-bold">
              <td class="py-2 text-slate-900 dark:text-white">Total</td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.loanInstallments.totalPlanned) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.loanInstallments.totalActual ?? 0) }}
              </td>
              <td
                class="py-2"
                :class="
                  deviationClass(
                    report.loanInstallments.totalDeviation,
                    'EXPENSE',
                  )
                "
              >
                {{ formatDeviation(report.loanInstallments.totalDeviation) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Section 4: Card payments (informational reminder, D11) -->
    <section
      class="space-y-3 rounded-2xl border border-slate-200 bg-white/50 p-5 dark:border-slate-800 dark:bg-slate-900/50"
    >
      <div>
        <h4 class="text-sm font-bold text-slate-900 dark:text-white">
          Pagos de tarjetas
        </h4>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          Ya contado en tus categorías
        </p>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[520px] text-left text-xs">
          <thead class="text-slate-500 dark:text-slate-400">
            <tr>
              <th class="pb-2 font-semibold">Tarjeta</th>
              <th class="pb-2 font-semibold">Día de pago</th>
              <th class="pb-2 font-semibold">Monto estimado</th>
              <th class="pb-2 font-semibold">Real</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="line in report.cardPayments.lines" :key="line.key">
              <td class="py-2 font-medium text-slate-900 dark:text-slate-100">
                {{ line.label }}
              </td>
              <td class="py-2 text-slate-500 dark:text-slate-400">
                {{ cardDueDayLabel(line) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.planned) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.actual ?? 0) }}
              </td>
            </tr>
            <tr class="font-bold">
              <td class="py-2 text-slate-900 dark:text-white">Total</td>
              <td class="py-2"></td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.cardPayments.totalPlanned) }}
              </td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.cardPayments.totalActual ?? 0) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Section 5: Planned savings (D6) -->
    <section
      class="space-y-3 rounded-2xl border border-slate-200 bg-white/50 p-5 dark:border-slate-800 dark:bg-slate-900/50"
    >
      <div>
        <h4 class="text-sm font-bold text-slate-900 dark:text-white">
          Ahorro planificado
        </h4>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          Sin registro fechado de aportes
        </p>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[480px] text-left text-xs">
          <thead class="text-slate-500 dark:text-slate-400">
            <tr>
              <th class="pb-2 font-semibold">Meta</th>
              <th class="pb-2 font-semibold">Planificado</th>
              <th class="pb-2 font-semibold">Real</th>
              <th class="pb-2 font-semibold">Diferencia</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
            <tr v-for="line in report.plannedSavings.lines" :key="line.key">
              <td class="py-2 font-medium text-slate-900 dark:text-slate-100">
                {{ line.label }}
                <span
                  v-if="goalCaption(line.key)"
                  class="ml-1 text-[11px] text-slate-500 dark:text-slate-400"
                >
                  {{ goalCaption(line.key) }}
                </span>
              </td>
              <td class="py-2 text-slate-900 dark:text-slate-100">
                {{ formatMoney(line.planned) }}
              </td>
              <td class="py-2 text-slate-500 dark:text-slate-400">
                {{
                  line.actual === null ? 'Real: —' : formatMoney(line.actual)
                }}
              </td>
              <td class="py-2 text-slate-500 dark:text-slate-400">
                {{ formatDeviation(line.deviation) }}
              </td>
            </tr>
            <tr class="font-bold">
              <td class="py-2 text-slate-900 dark:text-white">Total</td>
              <td class="py-2 text-slate-900 dark:text-white">
                {{ formatMoney(report.plannedSavings.totalPlanned) }}
              </td>
              <td class="py-2 text-slate-500 dark:text-slate-400">Real: —</td>
              <td class="py-2 text-slate-500 dark:text-slate-400">—</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
