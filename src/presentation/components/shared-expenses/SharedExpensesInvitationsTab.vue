<script setup lang="ts">
import { ref } from 'vue';

import type { HouseholdInvitation } from '../../../core/entities/SharedExpense';

interface Props {
  receivedInvitations: HouseholdInvitation[];
  sentInvitations: HouseholdInvitation[];
  inviteMessage?: string | null;
  inviteError?: string | null;
}

withDefaults(defineProps<Props>(), {
  inviteMessage: null,
  inviteError: null,
});

const emit = defineEmits<{
  (e: 'invite', email: string): void;
  (e: 'accept', invitationId: string): void;
  (e: 'decline', invitationId: string): void;
  (e: 'cancel', invitationId: string): void;
}>();

const email = ref('');

function handleInvite() {
  emit('invite', email.value);
}
</script>

<template>
  <div class="space-y-6">
    <section
      class="rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-5 space-y-3"
    >
      <h3 class="text-base font-bold text-slate-900 dark:text-white">
        Invitar por correo
      </h3>
      <form
        data-testid="invite-form"
        class="flex flex-col sm:flex-row gap-2"
        @submit.prevent="handleInvite"
      >
        <label
          class="flex-1 space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300"
        >
          <span>Correo electrónico</span>
          <input
            v-model="email"
            data-testid="invite-email-input"
            type="email"
            inputmode="email"
            class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm font-normal"
          />
        </label>
        <button
          type="submit"
          class="self-end min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-sm font-bold"
        >
          Invitar por correo
        </button>
      </form>

      <p
        v-if="inviteMessage"
        data-testid="invite-success"
        class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
      >
        {{ inviteMessage }}
      </p>
      <p
        v-if="inviteError"
        data-testid="invite-error"
        role="alert"
        class="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-600 dark:text-red-400"
      >
        {{ inviteError }}
      </p>
    </section>

    <section class="space-y-3">
      <h3 class="text-base font-bold text-slate-900 dark:text-white">
        Invitaciones pendientes
      </h3>
      <div
        v-if="receivedInvitations.length === 0"
        class="text-sm text-slate-500 dark:text-slate-400"
      >
        No tienes invitaciones pendientes.
      </div>
      <div
        v-for="invitation in receivedInvitations"
        :key="invitation.id"
        class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-4"
      >
        <div>
          <p class="text-sm font-bold text-slate-900 dark:text-white">
            {{ invitation.householdName || invitation.householdId }}
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            {{ invitation.invitedByName || invitation.invitedEmail }}
          </p>
        </div>
        <div class="flex gap-2">
          <button
            :data-testid="`accept-invitation-${invitation.id}`"
            type="button"
            class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-xs font-bold"
            @click="emit('accept', invitation.id)"
          >
            Aceptar
          </button>
          <button
            :data-testid="`decline-invitation-${invitation.id}`"
            type="button"
            class="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#283a59] text-xs font-semibold"
            @click="emit('decline', invitation.id)"
          >
            Rechazar
          </button>
        </div>
      </div>
    </section>

    <section v-if="sentInvitations.length > 0" class="space-y-3">
      <h3 class="text-base font-bold text-slate-900 dark:text-white">
        Invitaciones enviadas
      </h3>
      <div
        v-for="invitation in sentInvitations"
        :key="invitation.id"
        class="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/95 p-4"
      >
        <span class="text-sm text-slate-700 dark:text-slate-200">
          {{ invitation.invitedEmail }}
        </span>
        <button
          :data-testid="`cancel-invitation-${invitation.id}`"
          type="button"
          class="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#283a59] text-xs font-semibold"
          @click="emit('cancel', invitation.id)"
        >
          Cancelar
        </button>
      </div>
    </section>
  </div>
</template>
