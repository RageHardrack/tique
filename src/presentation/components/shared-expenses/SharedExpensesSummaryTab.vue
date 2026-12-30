<script setup lang="ts">
import { computed } from 'vue';

import { SETTLEMENT_STATUS_LABELS } from './labels';
import { buildBalanceLines, memberName } from './compute';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type { CounterpartyBalance } from '../../../core/services/SharedBalanceService';
import type { SharedProjectionResult } from '../../../core/services/SharedExpenseProjectionService';
import type {
  HouseholdMember,
  SharedBill,
  SharedBillTemplate,
} from '../../../core/entities/SharedExpense';

interface Props {
  members: HouseholdMember[];
  balances: CounterpartyBalance[];
  templates: SharedBillTemplate[];
  bills: SharedBill[];
  projection: SharedProjectionResult;
  baseCurrency: string;
  currentUserId: string;
  convertFn?: (
    amount: number,
    fromCurrency: string,
    toCurrency: string,
  ) => number;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'remove-member', userId: string): void;
  (e: 'mark-paid', billId: string, shareId: string): void;
  (e: 'record-payment', billId: string, shareId: string): void;
  (e: 'confirm-payment', settlementId: string): void;
  (e: 'reject-settlement', settlementId: string): void;
}>();

const balanceLines = computed(() =>
  buildBalanceLines(props.balances, props.baseCurrency),
);

const estimatedTotal = computed(() => props.projection.estimatedTotalBase);

const realTotal = computed(() => props.projection.realTotalBase);

const difference = computed(() => realTotal.value - estimatedTotal.value);

const isOwner = computed(
  () =>
    props.members.find((member) => member.id === props.currentUserId)?.role ===
    'OWNER',
);

const openShares = computed(() => {
  const rows: {
    key: string;
    billId: string;
    shareId: string;
    label: string;
    amount: number;
    currency: string;
    action: 'mark' | 'record';
  }[] = [];

  for (const bill of props.bills) {
    if (bill.status === 'VOID') continue;
    for (const share of bill.shares ?? []) {
      const remaining =
        Math.round((share.amount - share.amountSettled) * 100) / 100;
      if (remaining <= 0) continue;

      if (share.userId === props.currentUserId) {
        if (share.userId === bill.payerUserId) continue;
        rows.push({
          key: `${bill.id}-${share.id}-mark`,
          billId: bill.id,
          shareId: share.id,
          label: `${bill.name} · ${memberName(props.members, bill.payerUserId)}`,
          amount: remaining,
          currency: bill.currency,
          action: 'mark',
        });
      } else if (bill.payerUserId === props.currentUserId) {
        rows.push({
          key: `${bill.id}-${share.id}-record`,
          billId: bill.id,
          shareId: share.id,
          label: `${bill.name} · ${memberName(props.members, share.userId)}`,
          amount: remaining,
          currency: bill.currency,
          action: 'record',
        });
      }
    }
  }

  return rows;
});

const pendingSettlements = computed(() => {
  const rows: {
    id: string;
    label: string;
    amount: number;
    currency: string;
  }[] = [];
  for (const bill of props.bills) {
    if (bill.status === 'VOID') continue;
    for (const settlement of bill.settlements ?? []) {
      if (
        settlement.status === 'PENDING' &&
        settlement.creditorUserId === props.currentUserId
      ) {
        rows.push({
          id: settlement.id,
          label: `${bill.name} · ${memberName(props.members, settlement.debtorUserId)}`,
          amount: settlement.amount,
          currency: settlement.currency,
        });
      }
    }
  }
  return rows;
});

function format(amount: number, currency: string): string {
  return CurrencyFormatter.format(amount, currency);
}
</script>

<template>
  <div class="space-y-6">
    <section
      class="rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-5 space-y-4"
    >
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="rounded-xl bg-slate-50 dark:bg-[#0f1523] p-3">
          <p class="text-xs font-bold uppercase tracking-wider text-slate-500">
            Estimado
          </p>
          <p class="text-lg font-black text-slate-900 dark:text-white">
            {{ format(estimatedTotal, baseCurrency) }}
          </p>
        </div>
        <div class="rounded-xl bg-slate-50 dark:bg-[#0f1523] p-3">
          <p class="text-xs font-bold uppercase tracking-wider text-slate-500">
            Real
          </p>
          <p class="text-lg font-black text-slate-900 dark:text-white">
            {{ format(realTotal, baseCurrency) }}
          </p>
        </div>
        <div class="rounded-xl bg-slate-50 dark:bg-[#0f1523] p-3">
          <p class="text-xs font-bold uppercase tracking-wider text-slate-500">
            Diferencia
          </p>
          <p class="text-lg font-black text-slate-900 dark:text-white">
            {{ format(difference, baseCurrency) }}
          </p>
        </div>
      </div>

      <div class="space-y-1.5">
        <h3 class="text-base font-bold text-slate-900 dark:text-white">
          Saldos
        </h3>
        <p
          v-if="balanceLines.length === 0"
          data-testid="balances-empty"
          class="text-sm text-slate-500 dark:text-slate-400"
        >
          Todo al día
        </p>
        <p
          v-for="line in balanceLines"
          :key="line.key"
          data-testid="balance-line"
          class="text-sm font-semibold text-slate-800 dark:text-slate-100"
        >
          {{ line.text }}
        </p>
      </div>
    </section>

    <section
      class="rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-5 space-y-3"
    >
      <h3 class="text-base font-bold text-slate-900 dark:text-white">
        Miembros
      </h3>
      <div
        v-for="member in members"
        :key="member.id"
        class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#283a59] p-3"
      >
        <div class="min-w-0">
          <p class="text-sm font-bold text-slate-900 dark:text-white truncate">
            {{ member.name || member.email }}
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400 truncate">
            {{ member.email }}
          </p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span
            class="text-[11px] font-bold px-2 py-1 rounded-full bg-slate-100 dark:bg-[#0f1523] text-slate-600 dark:text-slate-300"
          >
            {{ member.role === 'OWNER' ? 'Propietario' : 'Miembro' }}
          </span>
          <button
            v-if="isOwner && member.id !== currentUserId"
            type="button"
            class="min-h-[44px] px-3 rounded-xl border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400"
            @click="emit('remove-member', member.id)"
          >
            Quitar
          </button>
        </div>
      </div>
    </section>

    <section
      v-if="openShares.length > 0 || pendingSettlements.length > 0"
      class="rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-5 space-y-3"
    >
      <h3 class="text-base font-bold text-slate-900 dark:text-white">Pagos</h3>

      <div
        v-for="row in openShares"
        :key="row.key"
        class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#283a59] p-3"
      >
        <div>
          <p class="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {{ row.label }}
          </p>
          <p class="text-xs text-slate-500">
            {{ format(row.amount, row.currency) }}
          </p>
        </div>
        <button
          v-if="row.action === 'mark'"
          type="button"
          class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-xs font-bold"
          @click="emit('mark-paid', row.billId, row.shareId)"
        >
          Marcar como pagado
        </button>
        <button
          v-else
          type="button"
          class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-xs font-bold"
          @click="emit('record-payment', row.billId, row.shareId)"
        >
          Registrar pago
        </button>
      </div>

      <div
        v-for="settlement in pendingSettlements"
        :key="settlement.id"
        class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3"
      >
        <div>
          <p class="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {{ settlement.label }}
          </p>
          <p class="text-xs text-slate-500">
            {{ SETTLEMENT_STATUS_LABELS.PENDING }} ·
            {{ format(settlement.amount, settlement.currency) }}
          </p>
        </div>
        <div class="flex gap-2">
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
    </section>
  </div>
</template>
