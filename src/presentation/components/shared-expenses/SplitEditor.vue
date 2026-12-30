<script setup lang="ts">
import { computed } from 'vue';

import { SPLIT_METHOD_LABELS } from './labels';
import { previewSplit } from '../../../core/services/SplitCalculator';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type {
  HouseholdMember,
  SplitFormState,
  SplitMethod,
} from '../../../core/entities/SharedExpense';

interface Props {
  members: HouseholdMember[];
  total: number;
  currency: string;
  currentUserId: string;
  error?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  error: null,
});

const model = defineModel<SplitFormState>({ required: true });

const methodOptions: { value: SplitMethod; label: string }[] = [
  { value: 'EQUAL', label: SPLIT_METHOD_LABELS.EQUAL },
  { value: 'PERCENT', label: SPLIT_METHOD_LABELS.PERCENT },
  { value: 'FIXED', label: SPLIT_METHOD_LABELS.FIXED },
  { value: 'SHARES', label: SPLIT_METHOD_LABELS.SHARES },
];

const activeMembers = computed(() =>
  props.members.filter((member) => member.status !== 'REMOVED'),
);

const preview = computed(() => previewSplit(model.value, props.total));

const myShare = computed(
  () =>
    preview.value.shares.find((share) => share.userId === props.currentUserId)
      ?.amount ?? 0,
);

function participant(userId: string) {
  return model.value.participants.find((row) => row.userId === userId);
}

function isSelected(userId: string): boolean {
  return participant(userId)?.selected ?? false;
}

function updateParticipant(
  userId: string,
  patch: { selected?: boolean; splitValue?: number | null },
) {
  const existing = participant(userId);
  const next = existing
    ? model.value.participants.map((row) =>
        row.userId === userId ? { ...row, ...patch } : row,
      )
    : [
        ...model.value.participants,
        {
          userId,
          selected: false,
          splitValue: null,
          ...patch,
        },
      ];
  model.value = { ...model.value, participants: next };
}

function toggleSelected(userId: string, event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  updateParticipant(userId, { selected: checked });
}

function updateSplitValue(userId: string, event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  const parsed = raw === '' ? null : Number(raw);
  updateParticipant(userId, {
    splitValue: parsed === null || Number.isNaN(parsed) ? null : parsed,
  });
}

function splitInputVisible(userId: string): boolean {
  if (!isSelected(userId)) return false;
  return model.value.method !== 'EQUAL';
}

function splitInputPlaceholder(): string {
  if (model.value.method === 'PERCENT') return '%';
  if (model.value.method === 'SHARES') return 'Partes';
  return 'Monto';
}

function nameFor(userId: string): string {
  const member = props.members.find((row) => row.id === userId);
  return member?.name || member?.email || userId;
}

function formatShare(amount: number): string {
  return CurrencyFormatter.format(amount, props.currency);
}
</script>

<template>
  <div
    class="space-y-4 rounded-2xl border border-slate-200 dark:border-[#283a59] p-4"
  >
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <label class="space-y-1.5 text-sm">
        <span class="font-semibold text-slate-700 dark:text-slate-200">
          ¿Quién pagó?
        </span>
        <select
          v-model="model.payerUserId"
          data-testid="payer-select"
          class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-slate-50 dark:bg-[#0f1523] px-3 py-2 text-sm"
        >
          <option
            v-for="member in activeMembers"
            :key="member.id"
            :value="member.id"
          >
            {{ member.name || member.email }}
          </option>
        </select>
      </label>

      <label class="space-y-1.5 text-sm">
        <span class="font-semibold text-slate-700 dark:text-slate-200">
          Método
        </span>
        <select
          v-model="model.method"
          data-testid="split-method"
          class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-slate-50 dark:bg-[#0f1523] px-3 py-2 text-sm"
        >
          <option
            v-for="option in methodOptions"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
      </label>
    </div>

    <fieldset class="space-y-2">
      <legend class="text-sm font-semibold text-slate-700 dark:text-slate-200">
        Participantes
      </legend>
      <div class="space-y-2">
        <div
          v-for="member in activeMembers"
          :key="member.id"
          class="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-slate-200 dark:border-[#283a59] p-3"
        >
          <label class="flex items-center gap-2 flex-1 min-h-[44px]">
            <input
              :data-testid="`participant-${member.id}`"
              type="checkbox"
              :checked="isSelected(member.id)"
              class="h-4 w-4"
              @change="toggleSelected(member.id, $event)"
            />
            <span
              class="text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              {{ member.name || member.email }}
            </span>
          </label>

          <input
            v-if="splitInputVisible(member.id)"
            :data-testid="`split-value-${member.id}`"
            type="number"
            inputmode="decimal"
            step="0.01"
            :placeholder="splitInputPlaceholder()"
            :value="participant(member.id)?.splitValue ?? ''"
            class="w-full sm:w-28 min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
            @input="updateSplitValue(member.id, $event)"
          />
        </div>
      </div>
    </fieldset>

    <div
      class="rounded-xl bg-slate-50 dark:bg-[#0f1523] border border-slate-200 dark:border-[#283a59] p-3 space-y-2"
    >
      <p class="text-xs font-bold uppercase tracking-wider text-slate-500">
        Vista previa
      </p>
      <div
        v-for="share in preview.shares"
        :key="share.userId"
        :data-testid="`preview-${share.userId}`"
        class="flex items-center justify-between text-xs"
      >
        <span class="text-slate-600 dark:text-slate-300">
          {{ nameFor(share.userId) }}
        </span>
        <span class="font-bold text-slate-900 dark:text-white">
          {{ formatShare(share.amount) }}
        </span>
      </div>
      <div
        data-testid="tu-parte"
        class="flex items-center justify-between border-t border-slate-200 dark:border-[#283a59] pt-2 text-sm"
      >
        <span class="font-semibold text-slate-700 dark:text-slate-200">
          Tu parte
        </span>
        <span class="font-black text-slate-900 dark:text-white">
          {{ formatShare(myShare) }}
        </span>
      </div>
    </div>

    <p
      v-if="preview.validationMessage"
      data-testid="split-validation"
      role="alert"
      class="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-600 dark:text-red-400"
    >
      {{ preview.validationMessage }}
    </p>
    <p
      v-if="error"
      role="alert"
      class="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-600 dark:text-red-400"
    >
      {{ error }}
    </p>
  </div>
</template>
