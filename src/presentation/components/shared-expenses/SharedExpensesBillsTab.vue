<script setup lang="ts">
import { computed } from 'vue';

import { memberName } from './compute';
import { DateFormatter } from '../../../core/services/DateFormatter';
import { BILL_STATUS_LABELS, SETTLEMENT_STATUS_LABELS } from './labels';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type { SharedProjectionLine } from '../../../core/services/SharedExpenseProjectionService';
import type { SharedProjectionResult } from '../../../core/services/SharedExpenseProjectionService';
import type {
  HouseholdMember,
  SharedBill,
  SharedBillTemplate,
} from '../../../core/entities/SharedExpense';

interface Props {
  bills: SharedBill[];
  templates: SharedBillTemplate[];
  members: HouseholdMember[];
  projection: SharedProjectionResult;
  currentUserId: string;
  baseCurrency: string;
  convertFn?: (
    amount: number,
    fromCurrency: string,
    toCurrency: string,
  ) => number;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'create'): void;
  (e: 'edit-amount', bill: SharedBill): void;
  (e: 'void', billId: string): void;
  (e: 'mark-paid', billId: string, shareId: string): void;
  (e: 'record-payment', billId: string, shareId: string): void;
  (e: 'confirm-payment', settlementId: string): void;
  (e: 'reject-settlement', settlementId: string): void;
}>();

const estimatedTotal = computed(() => props.projection.estimatedTotalBase);

const realTotal = computed(() => props.projection.realTotalBase);

const unconfirmedEstimates = computed<SharedProjectionLine[]>(() =>
  props.projection.lines.filter((line) => !line.confirmed),
);

const difference = computed(() => realTotal.value - estimatedTotal.value);

function format(amount: number, currency: string): string {
  return CurrencyFormatter.format(amount, currency);
}

function templateFor(bill: SharedBill): SharedBillTemplate | null {
  if (!bill.templateId) return null;
  return (
    props.templates.find((template) => template.id === bill.templateId) ?? null
  );
}

function myShare(bill: SharedBill) {
  return (
    bill.shares.find((share) => share.userId === props.currentUserId) ?? null
  );
}

function remaining(amount: number, settled: number): number {
  return Math.round((amount - settled) * 100) / 100;
}

function payerName(bill: SharedBill): string {
  return memberName(props.members, bill.payerUserId);
}

function periodLabel(bill: SharedBill): string {
  if (bill.periodKey) return bill.periodKey;
  return DateFormatter.format(bill.createdAt, 'YYYY-MM');
}
</script>

<template>
  <div class="space-y-5">
    <div
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div class="grid grid-cols-3 gap-2 flex-1">
        <div class="rounded-xl bg-slate-50 dark:bg-[#0f1523] p-2.5">
          <p
            class="text-[11px] font-bold uppercase tracking-wider text-slate-500"
          >
            Estimado
          </p>
          <p class="text-sm font-black text-slate-900 dark:text-white">
            {{ format(estimatedTotal, baseCurrency) }}
          </p>
        </div>
        <div class="rounded-xl bg-slate-50 dark:bg-[#0f1523] p-2.5">
          <p
            class="text-[11px] font-bold uppercase tracking-wider text-slate-500"
          >
            Real
          </p>
          <p class="text-sm font-black text-slate-900 dark:text-white">
            {{ format(realTotal, baseCurrency) }}
          </p>
        </div>
        <div class="rounded-xl bg-slate-50 dark:bg-[#0f1523] p-2.5">
          <p
            class="text-[11px] font-bold uppercase tracking-wider text-slate-500"
          >
            Diferencia
          </p>
          <p class="text-sm font-black text-slate-900 dark:text-white">
            {{ format(difference, baseCurrency) }}
          </p>
        </div>
      </div>
      <button
        type="button"
        data-testid="new-bill-btn"
        class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-sm font-bold"
        @click="emit('create')"
      >
        Registrar gasto
      </button>
    </div>

    <div
      v-if="unconfirmedEstimates.length > 0"
      data-testid="estimated-lines"
      class="space-y-1.5"
    >
      <div
        v-for="line in unconfirmedEstimates"
        :key="`${line.templateId}-${line.dayKey}`"
        class="flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs"
      >
        <span class="font-semibold text-amber-700 dark:text-amber-400">
          Estimado · {{ line.label }} · {{ line.dayKey }}
        </span>
        <span class="font-bold text-slate-900 dark:text-white">
          {{ format(line.estimatedTotal, line.currency) }}
        </span>
      </div>
    </div>

    <div
      v-if="bills.length === 0"
      class="rounded-2xl border border-dashed border-slate-200 dark:border-[#283a59] p-8 text-center text-sm text-slate-500"
    >
      Aún no hay gastos registrados en este hogar.
    </div>

    <div v-else class="space-y-3">
      <article
        v-for="bill in bills"
        :key="bill.id"
        :data-testid="`bill-row-${bill.id}`"
        class="rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-4 space-y-3"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">
              {{ bill.name }}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              {{ periodLabel(bill) }} · {{ payerName(bill) }}
            </p>
          </div>
          <span
            :data-testid="`bill-status-${bill.id}`"
            class="text-[11px] font-bold px-2 py-1 rounded-full bg-slate-100 dark:bg-[#0f1523] text-slate-700 dark:text-slate-200"
          >
            {{ BILL_STATUS_LABELS[bill.status] }}
          </span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div>
            <span class="text-slate-500">Total</span>
            <p class="font-bold text-slate-900 dark:text-white">
              {{ format(bill.amount, bill.currency) }}
            </p>
          </div>
          <div>
            <span class="text-slate-500">Mi parte</span>
            <p class="font-bold text-slate-900 dark:text-white">
              {{
                myShare(bill)
                  ? format(myShare(bill)!.amount, bill.currency)
                  : format(0, bill.currency)
              }}
            </p>
          </div>
          <div>
            <span class="text-slate-500">Mi pagado</span>
            <p class="font-bold text-slate-900 dark:text-white">
              {{
                myShare(bill)
                  ? format(myShare(bill)!.amountSettled, bill.currency)
                  : format(0, bill.currency)
              }}
            </p>
          </div>
          <div>
            <span class="text-slate-500">Real</span>
            <p class="font-bold text-slate-900 dark:text-white">
              {{ format(bill.amount, bill.currency) }}
            </p>
          </div>
        </div>

        <div v-if="templateFor(bill)" class="flex flex-wrap gap-2 text-[11px]">
          <span
            class="px-2 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 font-bold"
          >
            Estimado ·
            {{
              format(
                templateFor(bill)!.estimatedAmount,
                templateFor(bill)!.currency,
              )
            }}
          </span>
          <span
            class="px-2 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-700 dark:text-sky-400 font-bold"
          >
            Real · {{ format(bill.amount, bill.currency) }}
          </span>
        </div>

        <div v-if="bill.status !== 'VOID'" class="flex flex-wrap gap-2">
          <template
            v-for="share in bill.shares"
            :key="`${bill.id}-${share.id}`"
          >
            <button
              v-if="
                remaining(share.amount, share.amountSettled) > 0 &&
                share.userId === currentUserId &&
                bill.payerUserId !== currentUserId
              "
              type="button"
              class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-xs font-bold"
              @click="emit('mark-paid', bill.id, share.id)"
            >
              Marcar como pagado
            </button>
            <button
              v-if="
                remaining(share.amount, share.amountSettled) > 0 &&
                bill.payerUserId === currentUserId &&
                share.userId !== currentUserId
              "
              type="button"
              class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-xs font-bold"
              @click="emit('record-payment', bill.id, share.id)"
            >
              Registrar pago
            </button>
          </template>
        </div>

        <div v-if="bill.settlements.length > 0" class="space-y-2">
          <div
            v-for="settlement in bill.settlements"
            :key="settlement.id"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#283a59] p-3 text-xs"
          >
            <div>
              <p class="font-semibold text-slate-800 dark:text-slate-100">
                {{ memberName(members, settlement.debtorUserId) }} ·
                {{ format(settlement.amount, settlement.currency) }}
              </p>
              <p class="text-slate-500">
                {{ SETTLEMENT_STATUS_LABELS[settlement.status] }}
              </p>
            </div>
            <div
              v-if="
                settlement.status === 'PENDING' &&
                settlement.creditorUserId === currentUserId
              "
              class="flex gap-2"
            >
              <button
                type="button"
                class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-xs font-bold"
                @click="emit('confirm-payment', settlement.id)"
              >
                Confirmar pago
              </button>
              <button
                type="button"
                class="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#283a59] text-xs font-semibold"
                @click="emit('reject-settlement', settlement.id)"
              >
                Rechazar
              </button>
            </div>
          </div>
        </div>

        <div
          v-if="bill.createdById === currentUserId && bill.status !== 'VOID'"
          class="flex flex-wrap gap-2"
        >
          <button
            type="button"
            class="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#283a59] text-xs font-semibold"
            @click="emit('edit-amount', bill)"
          >
            Editar monto
          </button>
          <button
            type="button"
            class="min-h-[44px] px-4 rounded-xl border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400"
            @click="emit('void', bill.id)"
          >
            Anular
          </button>
        </div>
      </article>
    </div>
  </div>
</template>
