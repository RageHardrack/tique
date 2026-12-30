<script setup lang="ts">
import { memberName } from './compute';
import { FREQUENCY_LABELS, SPLIT_METHOD_LABELS } from './labels';
import { DateFormatter } from '../../../core/services/DateFormatter';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type {
  HouseholdMember,
  SharedBillTemplate,
} from '../../../core/entities/SharedExpense';

interface Props {
  templates: SharedBillTemplate[];
  members: HouseholdMember[];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'create'): void;
  (e: 'edit', template: SharedBillTemplate): void;
  (e: 'delete', templateId: string): void;
  (e: 'confirm-period', template: SharedBillTemplate): void;
}>();

function format(amount: number, currency: string): string {
  return CurrencyFormatter.format(amount, currency);
}

function dueDate(template: SharedBillTemplate): string {
  return DateFormatter.format(template.nextDueDate, 'DD MMM YYYY');
}

function payer(template: SharedBillTemplate): string {
  return memberName(props.members, template.payerUserId);
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex justify-end">
      <button
        type="button"
        data-testid="new-template-btn"
        class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-sm font-bold"
        @click="emit('create')"
      >
        Nueva plantilla
      </button>
    </div>

    <div
      v-if="templates.length === 0"
      class="rounded-2xl border border-dashed border-slate-200 dark:border-[#283a59] p-8 text-center text-sm text-slate-500"
    >
      Aún no hay plantillas en este hogar.
    </div>

    <div v-else class="space-y-3">
      <div
        class="hidden md:grid grid-cols-6 gap-2 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500"
      >
        <span>Nombre</span>
        <span>Monto estimado</span>
        <span>Moneda</span>
        <span>Frecuencia</span>
        <span>Próximo vencimiento</span>
        <span>Método</span>
      </div>

      <article
        v-for="template in templates"
        :key="template.id"
        class="rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-4 space-y-3"
      >
        <div class="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
          <div>
            <span class="md:hidden block text-slate-500">Nombre</span>
            <p class="font-bold text-slate-900 dark:text-white">
              {{ template.name }}
            </p>
            <p class="text-[11px] text-slate-500">{{ payer(template) }}</p>
          </div>
          <div>
            <span class="md:hidden block text-slate-500">Monto estimado</span>
            <p class="font-semibold text-slate-800 dark:text-slate-100">
              {{ format(template.estimatedAmount, template.currency) }}
            </p>
          </div>
          <div>
            <span class="md:hidden block text-slate-500">Moneda</span>
            <p class="font-semibold text-slate-800 dark:text-slate-100">
              {{ template.currency }}
            </p>
          </div>
          <div>
            <span class="md:hidden block text-slate-500">Frecuencia</span>
            <p class="font-semibold text-slate-800 dark:text-slate-100">
              {{ FREQUENCY_LABELS[template.frequency] }}
            </p>
          </div>
          <div>
            <span class="md:hidden block text-slate-500"
              >Próximo vencimiento</span
            >
            <p class="font-semibold text-slate-800 dark:text-slate-100">
              {{ dueDate(template) }}
            </p>
          </div>
          <div>
            <span class="md:hidden block text-slate-500">Método</span>
            <p class="font-semibold text-slate-800 dark:text-slate-100">
              {{ SPLIT_METHOD_LABELS[template.splitMethod] }}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-xs font-bold"
            @click="emit('confirm-period', template)"
          >
            Confirmar gasto del período
          </button>
          <button
            type="button"
            class="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#283a59] text-xs font-semibold"
            @click="emit('edit', template)"
          >
            Editar
          </button>
          <button
            type="button"
            class="min-h-[44px] px-4 rounded-xl border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400"
            @click="emit('delete', template.id)"
          >
            Eliminar
          </button>
        </div>
      </article>
    </div>
  </div>
</template>
