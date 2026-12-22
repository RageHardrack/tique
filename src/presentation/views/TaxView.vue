<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

import { useAuthStore } from '../store/auth';
import AppLayout from '../layouts/AppLayout.vue';
import { useTaxStore } from '../store/tax.store';
import { useCategoryStore } from '../store/categories';
import { DateFormatter } from '../../core/services/DateFormatter';
import { CurrencyFormatter } from '../../core/services/CurrencyFormatter';
import { SunatProfilePolicy } from '../../core/services/SunatProfilePolicy';
import { SunatHistoryService } from '../../core/services/SunatHistoryService';
import type {
  TaxCalendarStatus,
  TaxHistoryPayment,
  TaxPaymentConcept,
} from '../../core/entities/Tax';

const authStore = useAuthStore();
const taxStore = useTaxStore();
const categoryStore = useCategoryStore();

const isActivating = ref(false);
const rucInput = ref('');
const countryInput = ref('PE');

const availableYears = [2024, 2025, 2026];

const isSunatFeatureActive = computed(() =>
  SunatProfilePolicy.isActive(taxStore.profile),
);

onMounted(async () => {
  if (!authStore.user?.id) return;
  const userId = authStore.user.id;
  await taxStore.fetchProfile(userId);
  if (taxStore.profile.taxProfileEnabled) {
    rucInput.value = taxStore.profile.taxRuc || '';
    countryInput.value = taxStore.profile.taxCountry || 'PE';
    const loaders: Promise<unknown>[] = [
      taxStore.fetchProjection(userId),
      taxStore.fetchDeductibles(userId),
    ];
    if (isSunatFeatureActive.value) {
      loaders.push(
        taxStore.fetchHistory(userId),
        categoryStore.fetchCategories(userId),
      );
    }
    await Promise.all(loaders);
  }
});

async function handleToggleProfile(enable: boolean) {
  if (!authStore.user?.id) return;
  isActivating.value = true;
  try {
    await taxStore.updateProfile(authStore.user.id, {
      taxProfileEnabled: enable,
      taxCountry: countryInput.value,
      taxRuc: rucInput.value.trim() || undefined,
    });
    if (enable) {
      const loaders: Promise<unknown>[] = [
        taxStore.fetchProjection(authStore.user.id),
        taxStore.fetchDeductibles(authStore.user.id),
      ];
      if (isSunatFeatureActive.value) {
        loaders.push(
          taxStore.fetchHistory(authStore.user.id),
          categoryStore.fetchCategories(authStore.user.id),
        );
      }
      await Promise.all(loaders);
    }
  } finally {
    isActivating.value = false;
  }
}

const paymentCategoryId = computed({
  get: () => taxStore.profile.taxPaymentCategoryId ?? '',
  set: (value: string) => {
    void handlePaymentCategoryChange(value);
  },
});

async function handlePaymentCategoryChange(categoryId: string) {
  if (!authStore.user?.id) return;
  try {
    await taxStore.updatePaymentCategory(authStore.user.id, categoryId || null);
  } catch {
    // The store keeps the error state; the picker keeps its current value.
  }
}

const expenseCategories = computed(() =>
  categoryStore.categories.filter((category) => category.type === 'EXPENSE'),
);

const history = computed(() => taxStore.history);

function getStatusLabel(status: TaxCalendarStatus) {
  return SunatHistoryService.statusLabel(status);
}

function getConceptLabel(concept: TaxPaymentConcept | null) {
  return SunatHistoryService.conceptLabel(concept);
}

function getPaymentPeriod(payment: TaxHistoryPayment) {
  return SunatHistoryService.periodForMonth(payment);
}

async function handleYearChange(year: number) {
  if (!authStore.user?.id) return;
  await taxStore.changeYear(authStore.user.id, year);
}

const projection = computed(() => taxStore.projection);
const deductibles = computed(() => taxStore.deductibles);
const forecast = computed(() => projection.value?.yearEndForecast ?? null);

const deductibleProgressPct = computed(() => {
  if (!projection.value) return 0;
  const max = projection.value.deductible3UitLimit;
  if (!max || max <= 0) return 0;
  return Math.min(
    100,
    Math.round((projection.value.appliedDeductible3Uit / max) * 100),
  );
});

function formatMoney(amount: number) {
  return CurrencyFormatter.format(amount, 'PEN');
}

function getDeductionLabel(type: string) {
  switch (type) {
    case 'RESTAURANT_BAR':
      return 'Restaurante / Bar (15%)';
    case 'HOTEL':
      return 'Hotel / Hospedaje (15%)';
    case 'RENTAL':
      return 'Alquiler de Inmueble (30%)';
    case 'PROFESSIONAL_SERVICE':
      return 'Servicio Profesional 4ta (30%)';
    case 'DOMESTIC_WORKER':
      return 'Trabajadora del Hogar (100%)';
    default:
      return type;
  }
}
</script>

<template>
  <AppLayout
    title="Impuestos & SUNAT"
    subtitle="Proyección y cálculo tributario de Renta de Trabajo (4ta y 5ta Categoría)"
  >
    <div class="space-y-6">
      <!-- Header Action Bar -->
      <div
        class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <h1
            class="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5"
          >
            <UIcon name="i-heroicons-scale" class="w-8 h-8 text-sky-500" />
            Impuestos & SUNAT (Renta de Trabajo)
          </h1>
          <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Proyección en vivo de 4ta (Recibos por Honorarios) y 5ta Categoría
            (Planilla) para Perú.
          </p>
        </div>

        <!-- Year Selector -->
        <div
          v-if="taxStore.profile.taxProfileEnabled"
          class="flex items-center gap-2"
        >
          <span class="text-xs font-bold text-slate-500"
            >Ejercicio Fiscal:</span
          >
          <div
            class="flex p-1 rounded-xl bg-slate-200 dark:bg-[#162032] border border-slate-300 dark:border-slate-800"
          >
            <button
              v-for="yr in availableYears"
              :key="yr"
              type="button"
              class="px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
              :class="[
                taxStore.selectedYear === yr
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white',
              ]"
              @click="handleYearChange(yr)"
            >
              {{ yr }}
            </button>
          </div>
        </div>
      </div>

      <!-- Activation Card if profile is disabled -->
      <div
        v-if="!taxStore.profile.taxProfileEnabled"
        class="p-8 rounded-3xl bg-gradient-to-br from-sky-500/10 via-slate-50 to-blue-500/10 dark:from-sky-950/30 dark:via-[#0f1523] dark:to-[#162032] border border-sky-500/30 text-center space-y-4 max-w-2xl mx-auto"
      >
        <div
          class="inline-flex p-3.5 rounded-2xl bg-sky-500/20 text-sky-500 dark:text-sky-400"
        >
          <UIcon
            name="i-heroicons-document-currency-dollar"
            class="w-10 h-10"
          />
        </div>
        <h2 class="text-xl font-bold text-slate-900 dark:text-white">
          Activar Gestión Tributaria SUNAT (Perú)
        </h2>
        <p
          class="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed"
        >
          Este módulo calcula automáticamente tus deducciones de 7 UIT, gastos
          deducibles de hasta 3 UIT, tramos progresivos de renta de trabajo y
          retenciones del 8% de 4ta categoría.
        </p>

        <div
          class="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-sm mx-auto text-left pt-2"
        >
          <div class="space-y-1">
            <label class="text-xs font-bold text-slate-700 dark:text-slate-300"
              >RUC Persona Natural</label
            >
            <UInput
              v-model="rucInput"
              placeholder="Ej: 15548932014"
              class="w-full"
            />
          </div>
          <div class="space-y-1">
            <label class="text-xs font-bold text-slate-700 dark:text-slate-300"
              >País</label
            >
            <select
              v-model="countryInput"
              class="w-full rounded-md border border-[#283a59] bg-[#0f1523] px-3 py-2 text-sm text-[#f1f5f9] focus:border-[#4D7EA8] focus:outline-none min-h-[40px]"
            >
              <option value="PE">Perú (SUNAT)</option>
            </select>
          </div>
        </div>

        <div class="pt-4">
          <UButton
            color="primary"
            class="font-bold min-h-[44px] px-6"
            :loading="isActivating"
            @click="handleToggleProfile(true)"
          >
            Activar Módulo Tributario
          </UButton>
        </div>
      </div>

      <!-- Active Tax Dashboard -->
      <div v-else class="space-y-6">
        <!-- SUNAT Payment Category Picker (D5) -->
        <div
          v-if="isSunatFeatureActive"
          class="p-5 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 shadow-sm space-y-2"
        >
          <label
            for="tax-payment-category"
            class="block text-sm font-bold text-slate-900 dark:text-white"
          >
            Categoría de pagos a SUNAT
          </label>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Los gastos de esta categoría y sus subcategorías entran al historial
            de pagos a SUNAT.
          </p>
          <select
            id="tax-payment-category"
            v-model="paymentCategoryId"
            data-testid="tax-payment-category"
            class="w-full sm:max-w-md px-3 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
          >
            <option value="">Sin categoría de pagos SUNAT</option>
            <option
              v-for="category in expenseCategories"
              :key="category.id"
              :value="category.id"
            >
              {{ category.name }}
            </option>
          </select>
        </div>

        <!-- Top Summary Metrics Grid -->
        <div
          v-if="projection"
          class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <!-- Renta Bruta 4ta & 5ta -->
          <div
            class="p-5 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 shadow-sm space-y-2"
          >
            <span
              class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Ingresos Totales (Bruto)
            </span>
            <div
              class="text-2xl font-black text-slate-900 dark:text-white font-mono"
            >
              {{ formatMoney(projection.totalGrossIncome) }}
            </div>
            <div
              class="text-[11px] text-slate-500 space-y-0.5 pt-1 border-t border-slate-100 dark:border-slate-800"
            >
              <div>
                4ta (Honorarios):
                <span class="font-bold font-mono">{{
                  formatMoney(projection.grossFourthCategory)
                }}</span>
              </div>
              <div>
                5ta (Planilla):
                <span class="font-bold font-mono">{{
                  formatMoney(projection.grossFifthCategory)
                }}</span>
              </div>
            </div>
          </div>

          <!-- Deducciones Totales (7 UIT + 3 UIT) -->
          <div
            class="p-5 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 shadow-sm space-y-2"
          >
            <span
              class="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400"
            >
              Deducciones Computadas
            </span>
            <div
              class="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono"
            >
              -
              {{
                formatMoney(
                  projection.totalDeductions +
                    projection.fourthCategoryDeduction20,
                )
              }}
            </div>
            <div
              class="text-[11px] text-slate-500 space-y-0.5 pt-1 border-t border-slate-100 dark:border-slate-800"
            >
              <div>
                20% Legal 4ta:
                <span class="font-bold font-mono"
                  >-{{
                    formatMoney(projection.fourthCategoryDeduction20)
                  }}</span
                >
              </div>
              <div>
                7 UIT Fija:
                <span class="font-bold font-mono"
                  >-{{ formatMoney(projection.fixedDeduction7Uit) }}</span
                >
              </div>
              <div>
                3 UIT Adicionales:
                <span class="font-bold font-mono"
                  >-{{ formatMoney(projection.appliedDeductible3Uit) }}</span
                >
              </div>
            </div>
          </div>

          <!-- Base Imponible Neta & Impuesto -->
          <div
            class="p-5 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 shadow-sm space-y-2"
          >
            <span
              class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Impuesto Calculado
            </span>
            <div
              class="text-2xl font-black text-slate-900 dark:text-white font-mono"
            >
              {{ formatMoney(projection.totalCalculatedTax) }}
            </div>
            <div
              class="text-[11px] text-slate-500 space-y-0.5 pt-1 border-t border-slate-100 dark:border-slate-800"
            >
              <div>
                Renta Neta Imponible:
                <span class="font-bold font-mono">{{
                  formatMoney(projection.netTaxableIncome)
                }}</span>
              </div>
              <div>
                Retenciones 4ta & 5ta:
                <span class="font-bold font-mono"
                  >-{{ formatMoney(projection.totalWithholdings) }}</span
                >
              </div>
            </div>
          </div>

          <!-- Saldo a Pagar o Saldo a Favor -->
          <div
            class="p-5 rounded-2xl border shadow-sm space-y-2"
            :class="[
              projection.status === 'REFUND_DUE'
                ? 'bg-emerald-500/10 border-emerald-500/30'
                : projection.status === 'PAYMENT_DUE'
                  ? 'bg-rose-500/10 border-rose-500/30'
                  : 'bg-white dark:bg-[#162032] border-slate-200 dark:border-[#283a59]/60',
            ]"
          >
            <span
              class="text-xs font-bold uppercase tracking-wider"
              :class="[
                projection.status === 'REFUND_DUE'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : projection.status === 'PAYMENT_DUE'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500',
              ]"
            >
              {{
                projection.status === 'REFUND_DUE'
                  ? 'Saldo a Favor (Devolución)'
                  : projection.status === 'PAYMENT_DUE'
                    ? 'Saldo por Regularizar'
                    : 'Al Día con SUNAT'
              }}
            </span>
            <div
              class="text-2xl font-black font-mono"
              :class="[
                projection.status === 'REFUND_DUE'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : projection.status === 'PAYMENT_DUE'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white',
              ]"
            >
              {{ formatMoney(Math.abs(projection.estimatedTaxDue)) }}
            </div>
            <p
              class="text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-800"
            >
              {{
                projection.status === 'REFUND_DUE'
                  ? 'SUNAT te devolverá este excedente tras la DJ Anual.'
                  : projection.status === 'PAYMENT_DUE'
                    ? 'Monto estimado a pagar en la regularización anual.'
                    : 'No tienes pagos pendientes proyectados.'
              }}
            </p>
          </div>
        </div>

        <!-- Year-End Forecast (D4) -->
        <div
          v-if="isSunatFeatureActive && forecast"
          data-testid="tax-year-end-forecast"
          class="p-6 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 shadow-sm space-y-4"
        >
          <div>
            <h3 class="text-base font-bold text-slate-900 dark:text-white">
              Estimación al cierre del año
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Incluye cobros recurrentes pendientes hasta el 31/12. Los pagos
              realizados no modifican esta estimación.
            </p>
          </div>
          <dl
            class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs"
          >
            <div
              class="p-3 rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-100 dark:border-slate-800 space-y-1"
            >
              <dt class="text-slate-500">Ingresos 4ta proyectados</dt>
              <dd
                class="text-base font-black font-mono text-slate-900 dark:text-white"
              >
                {{ formatMoney(forecast.projected.grossFourthCategory) }}
              </dd>
            </div>
            <div
              class="p-3 rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-100 dark:border-slate-800 space-y-1"
            >
              <dt class="text-slate-500">Retenciones 4ta estimadas</dt>
              <dd
                class="text-base font-black font-mono text-slate-900 dark:text-white"
              >
                {{ formatMoney(forecast.projected.fourthCategoryWithholdings) }}
              </dd>
            </div>
            <div
              class="p-3 rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-100 dark:border-slate-800 space-y-1"
            >
              <dt class="text-slate-500">Ingresos 5ta proyectados</dt>
              <dd
                class="text-base font-black font-mono text-slate-900 dark:text-white"
              >
                {{ formatMoney(forecast.projected.grossFifthCategory) }}
              </dd>
            </div>
            <div
              class="p-3 rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-100 dark:border-slate-800 space-y-1"
            >
              <dt class="text-slate-500">Impuesto calculado</dt>
              <dd
                class="text-base font-black font-mono text-slate-900 dark:text-white"
              >
                {{ formatMoney(forecast.projected.totalCalculatedTax) }}
              </dd>
            </div>
            <div
              class="p-3 rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-100 dark:border-slate-800 space-y-1"
            >
              <dt class="text-slate-500">Saldo estimado</dt>
              <dd
                class="text-base font-black font-mono text-slate-900 dark:text-white"
              >
                {{ formatMoney(forecast.projected.estimatedTaxDue) }}
              </dd>
            </div>
          </dl>
        </div>

        <!-- Deductions 3 UIT Progress Bar -->
        <div
          v-if="projection"
          class="p-6 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 space-y-4"
        >
          <div
            class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
          >
            <div>
              <h3
                class="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
              >
                <UIcon
                  name="i-heroicons-sparkles"
                  class="w-5 h-5 text-amber-500"
                />
                Deducción Adicional de hasta 3 UIT (Gastos Personales)
              </h3>
              <p class="text-xs text-slate-500 mt-0.5">
                Tope legal máximo de 3 UIT =
                {{ formatMoney(projection.deductible3UitLimit) }} (Restaurantes,
                Hoteles, Alquileres, Servicios 4ta).
              </p>
            </div>
            <div class="text-right">
              <span class="text-lg font-black font-mono text-sky-500">
                {{ formatMoney(projection.appliedDeductible3Uit) }}
              </span>
              <span class="text-xs text-slate-400 font-mono">
                / {{ formatMoney(projection.deductible3UitLimit) }}</span
              >
            </div>
          </div>

          <!-- Progress Bar -->
          <div
            class="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3.5 overflow-hidden p-0.5"
          >
            <div
              class="bg-gradient-to-r from-sky-500 to-emerald-500 h-full rounded-full transition-all duration-500"
              :style="{ width: `${deductibleProgressPct}%` }"
            />
          </div>
        </div>

        <!-- Progressive Brackets (Tramos SUNAT) -->
        <div
          v-if="projection"
          class="p-6 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 space-y-4"
        >
          <h3 class="text-base font-bold text-slate-900 dark:text-white">
            Escala Progresiva Acumulativa (Cálculo por Tramos)
          </h3>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800"
              >
                <tr>
                  <th class="py-2 px-3">Tramo</th>
                  <th class="py-2 px-3">Rango en UIT</th>
                  <th class="py-2 px-3">Tasa %</th>
                  <th class="py-2 px-3 text-right">Base Gravada</th>
                  <th class="py-2 px-3 text-right">Impuesto Resultante</th>
                </tr>
              </thead>
              <tbody
                class="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono"
              >
                <tr
                  v-for="b in projection.brackets"
                  :key="b.bracketNumber"
                  :class="
                    b.taxableAmount > 0
                      ? 'bg-sky-50/30 dark:bg-sky-950/20 font-bold'
                      : 'opacity-60'
                  "
                >
                  <td class="py-2.5 px-3">Tramo {{ b.bracketNumber }}</td>
                  <td class="py-2.5 px-3">{{ b.description }}</td>
                  <td class="py-2.5 px-3 text-sky-500 font-bold">
                    {{ Math.round(b.rate * 100) }}%
                  </td>
                  <td class="py-2.5 px-3 text-right">
                    {{ formatMoney(b.taxableAmount) }}
                  </td>
                  <td
                    class="py-2.5 px-3 text-right text-slate-900 dark:text-white"
                  >
                    {{ formatMoney(b.taxAmount) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Deductibles History Table -->
        <div
          v-if="deductibles && deductibles.length > 0"
          class="p-6 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 space-y-4"
        >
          <h3 class="text-base font-bold text-slate-900 dark:text-white">
            Gastos Deducibles Registrados (Año {{ taxStore.selectedYear }})
          </h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800"
              >
                <tr>
                  <th class="py-2 px-3">Fecha</th>
                  <th class="py-2 px-3">Tipo de Deducción</th>
                  <th class="py-2 px-3">N° Comprobante</th>
                  <th class="py-2 px-3">Nota / Detalle</th>
                  <th class="py-2 px-3 text-right">Monto Pagado</th>
                  <th class="py-2 px-3 text-right">Deducción Real</th>
                </tr>
              </thead>
              <tbody
                class="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono"
              >
                <tr v-for="item in deductibles" :key="item.id">
                  <td class="py-2 px-3">
                    {{ DateFormatter.format(item.date, 'DD/MM/YYYY') }}
                  </td>
                  <td class="py-2 px-3 font-sans">
                    {{ getDeductionLabel(item.deductionType) }}
                  </td>
                  <td class="py-2 px-3">{{ item.documentNumber || '-' }}</td>
                  <td class="py-2 px-3 font-sans">{{ item.note || '-' }}</td>
                  <td class="py-2 px-3 text-right">
                    {{ formatMoney(item.originalAmount) }}
                  </td>
                  <td class="py-2 px-3 text-right text-emerald-500 font-bold">
                    {{ formatMoney(item.deductibleAmount) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <!-- SUNAT History (D7) -->
        <div
          v-if="isSunatFeatureActive"
          data-testid="tax-sunat-history"
          class="p-6 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 space-y-4"
        >
          <h3 class="text-base font-bold text-slate-900 dark:text-white">
            Historial SUNAT
          </h3>

          <p
            v-if="taxStore.historyError"
            role="alert"
            class="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium"
          >
            {{ taxStore.historyError }}
          </p>

          <div v-if="history" class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800"
              >
                <tr>
                  <th class="py-2 px-3">Período</th>
                  <th class="py-2 px-3 text-right">Ingresos 4ta</th>
                  <th class="py-2 px-3 text-right">RHE emitidos</th>
                  <th class="py-2 px-3 text-right">Retenciones</th>
                  <th class="py-2 px-3">Estado</th>
                  <th class="py-2 px-3">Vencimiento</th>
                  <th class="py-2 px-3">Pagos</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800/60">
                <tr
                  v-for="month in history.months"
                  :key="month.period"
                  data-testid="tax-history-month"
                >
                  <td class="py-2.5 px-3 font-mono">{{ month.period }}</td>
                  <td class="py-2.5 px-3 text-right font-mono">
                    {{ formatMoney(month.fourthCategoryIncome) }}
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono">
                    {{ month.rheCount }}
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono">
                    {{ formatMoney(month.withholdings) }}
                  </td>
                  <td class="py-2.5 px-3">
                    {{ getStatusLabel(month.status) }}
                  </td>
                  <td class="py-2.5 px-3 font-mono">{{ month.dueDate }}</td>
                  <td class="py-2.5 px-3">
                    <div
                      v-if="month.payments.length === 0"
                      class="text-slate-400 font-sans"
                    >
                      Sin pagos
                    </div>
                    <div v-else class="space-y-1">
                      <div class="font-bold font-mono">
                        {{ formatMoney(month.paymentsTotal) }}
                      </div>
                      <div
                        v-for="payment in month.payments"
                        :key="payment.id"
                        class="flex flex-wrap items-center gap-1.5 text-[11px]"
                      >
                        <span>{{ getConceptLabel(payment.concept) }}</span>
                        <span class="font-mono">{{
                          getPaymentPeriod(payment)
                        }}</span>
                        <span class="font-mono">{{
                          formatMoney(payment.amountPen)
                        }}</span>
                        <span
                          v-if="payment.assignedBy === 'DATE'"
                          class="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold"
                        >
                          Asignado por fecha
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Annual Regularization and Other Payments -->
        <div
          v-if="
            isSunatFeatureActive && history && history.annualPayments.length > 0
          "
          data-testid="tax-annual-payments"
          class="p-6 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 space-y-4"
        >
          <h3 class="text-base font-bold text-slate-900 dark:text-white">
            Regularización anual y otros pagos
          </h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800"
              >
                <tr>
                  <th class="py-2 px-3">Fecha</th>
                  <th class="py-2 px-3">Concepto</th>
                  <th class="py-2 px-3">Período</th>
                  <th class="py-2 px-3 text-right">Monto</th>
                  <th class="py-2 px-3">Nota</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800/60">
                <tr
                  v-for="payment in history.annualPayments"
                  :key="payment.id"
                  data-testid="tax-annual-payment"
                >
                  <td class="py-2.5 px-3 font-mono">
                    {{ DateFormatter.format(payment.date, 'DD/MM/YYYY') }}
                  </td>
                  <td class="py-2.5 px-3">
                    {{ getConceptLabel(payment.concept) }}
                  </td>
                  <td class="py-2.5 px-3 font-mono">
                    {{ payment.period || '-' }}
                  </td>
                  <td class="py-2.5 px-3 text-right font-mono">
                    {{ formatMoney(payment.amountPen) }}
                  </td>
                  <td class="py-2.5 px-3">{{ payment.note || '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Upcoming Due Dates (D7) -->
        <div
          v-if="isSunatFeatureActive"
          data-testid="tax-upcoming-due-dates"
          class="p-6 rounded-2xl bg-white dark:bg-[#162032] border border-slate-200 dark:border-[#283a59]/60 space-y-4"
        >
          <h3 class="text-base font-bold text-slate-900 dark:text-white">
            Próximos vencimientos
          </h3>

          <p
            v-if="!history || history.upcomingDueDates.length === 0"
            class="text-sm text-slate-500 dark:text-slate-400"
          >
            Sin vencimientos próximos
          </p>

          <div v-else class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800"
              >
                <tr>
                  <th class="py-2 px-3">Período</th>
                  <th class="py-2 px-3">Vencimiento</th>
                  <th class="py-2 px-3 text-right">Días restantes</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800/60">
                <tr
                  v-for="due in history.upcomingDueDates"
                  :key="due.period"
                  data-testid="tax-upcoming-due-date"
                >
                  <td class="py-2.5 px-3 font-mono">{{ due.period }}</td>
                  <td class="py-2.5 px-3 font-mono">{{ due.dueDate }}</td>
                  <td class="py-2.5 px-3 text-right font-mono">
                    {{ due.daysUntil }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
