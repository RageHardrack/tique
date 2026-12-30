<script setup lang="ts">
import { computed, ref } from 'vue';

import { useAuthStore } from '../store/auth';
import AppLayout from '../layouts/AppLayout.vue';
import { TimezoneService } from '../../core/services/TimezoneService';
import TimezoneSelector from '../components/profile/TimezoneSelector.vue';
import ProfileIdentityCard from '../components/profile/ProfileIdentityCard.vue';

const authStore = useAuthStore();

/**
 * The zone list comes from `Intl` once per visit; the device zone is read at
 * setup so the "usar la zona de este dispositivo" action needs no second read.
 */
const baseZones = TimezoneService.listZones();
const deviceTimezone = TimezoneService.detectBrowserTimezone();

const currentTimezone = computed(() => authStore.user?.timezone ?? null);
const selectedTimezone = ref<string | null>(currentTimezone.value);
const isSaving = ref(false);
const successMessage = ref('');
const errorMessage = ref('');

const zoneOptions = computed(() =>
  TimezoneService.includeZones(
    baseZones,
    selectedTimezone.value,
    deviceTimezone,
  ),
);

const hasChanges = computed(
  () =>
    selectedTimezone.value !== null &&
    selectedTimezone.value !== currentTimezone.value,
);

const canSave = computed(() => hasChanges.value && !isSaving.value);

function useDeviceTimezone() {
  if (!deviceTimezone) return;
  selectedTimezone.value = deviceTimezone;
}

async function saveTimezone() {
  if (!selectedTimezone.value) return;

  isSaving.value = true;
  successMessage.value = '';
  errorMessage.value = '';

  try {
    await authStore.updateTimezone(selectedTimezone.value);
    successMessage.value = `Zona horaria actualizada a ${selectedTimezone.value}.`;
  } catch (e) {
    errorMessage.value =
      (e as Error).message || 'No se pudo guardar la zona horaria.';
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <AppLayout
    title="Perfil"
    subtitle="Tu cuenta y la zona horaria con la que Tique agrupa tus finanzas"
  >
    <div class="space-y-5">
      <ProfileIdentityCard
        :name="authStore.user?.name"
        :email="authStore.user?.email ?? ''"
      />

      <section
        aria-labelledby="timezone-title"
        class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#283a59]/60 dark:bg-[#162032]"
      >
        <div
          class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
        >
          <h2
            id="timezone-title"
            class="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
          >
            <UIcon
              name="i-heroicons-globe-alt"
              class="h-5 w-5 text-[#1B3E9B] dark:text-sky-400"
            />
            Zona horaria
          </h2>
          <p
            data-testid="timezone-current"
            class="text-xs font-semibold text-slate-500 dark:text-slate-400"
          >
            Actual:
            <span class="font-mono text-slate-900 dark:text-slate-100">{{
              currentTimezone ?? 'sin definir'
            }}</span>
          </p>
        </div>

        <p
          data-testid="timezone-explanation"
          class="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400"
        >
          Tu zona horaria decide en qué <strong>día y mes</strong> cuenta cada
          movimiento en tus reportes; los impuestos siempre usan el calendario
          de Lima.
        </p>

        <p
          v-if="authStore.timezoneError"
          data-testid="profile-notice"
          role="status"
          class="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-400"
        >
          {{ authStore.timezoneError }}
        </p>

        <div class="mt-4 flex flex-col gap-2">
          <button
            type="button"
            data-testid="use-device-timezone-btn"
            class="flex items-center justify-center gap-2 rounded-xl border border-[#1B3E9B]/40 bg-[#1B3E9B]/5 px-3 py-2 text-xs font-bold text-[#1B3E9B] min-h-[44px] transition-colors active:scale-95 disabled:opacity-50 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300"
            :disabled="!deviceTimezone"
            @click="useDeviceTimezone"
          >
            <UIcon name="i-heroicons-computer-desktop" class="h-4 w-4" />
            Usar la zona de este dispositivo
          </button>

          <p
            v-if="!deviceTimezone"
            class="text-[11px] text-slate-500 dark:text-slate-400"
          >
            Tu navegador no informa una zona horaria válida, elígela en la
            lista.
          </p>
        </div>

        <div class="mt-4">
          <TimezoneSelector v-model="selectedTimezone" :zones="zoneOptions" />
        </div>

        <div
          v-if="errorMessage"
          data-testid="profile-error"
          role="alert"
          class="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          {{ errorMessage }}
        </div>

        <p
          v-if="successMessage"
          data-testid="profile-success"
          role="status"
          class="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
        >
          {{ successMessage }}
        </p>

        <button
          type="button"
          data-testid="save-timezone-btn"
          class="mt-4 w-full rounded-xl bg-[#1B3E9B] px-4 py-2.5 text-sm font-bold text-white min-h-[44px] transition-colors active:scale-95 disabled:opacity-50 sm:w-auto dark:bg-sky-600"
          :disabled="!canSave"
          @click="saveTimezone"
        >
          {{ isSaving ? 'Guardando…' : 'Guardar zona horaria' }}
        </button>
      </section>
    </div>
  </AppLayout>
</template>
