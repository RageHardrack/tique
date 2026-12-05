<script setup lang="ts">
import { computed, ref } from 'vue';

import { TimezoneService } from '../../../core/services/TimezoneService';

interface Props {
  zones: string[];
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Buscar una zona horaria (ej. Caracas)',
});

const selectedTimezone = defineModel<string | null>({ default: null });

const search = ref('');

const filteredZones = computed(() =>
  TimezoneService.filterZones(props.zones, search.value),
);

function displayZone(zone: string): string {
  return zone.replace(/_/g, ' ');
}

function selectZone(zone: string) {
  selectedTimezone.value = zone;
}
</script>

<template>
  <div class="space-y-2">
    <label
      for="timezone-search"
      class="block text-xs font-bold text-slate-700 dark:text-slate-300"
    >
      Zona horaria
    </label>

    <input
      id="timezone-search"
      v-model="search"
      data-testid="timezone-search"
      type="search"
      autocomplete="off"
      :placeholder="placeholder"
      class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 min-h-[44px] placeholder:text-slate-400 focus:border-[#1B3E9B] focus:outline-none focus:ring-2 focus:ring-[#1B3E9B]/30 dark:border-[#283a59] dark:bg-[#0f1523] dark:text-slate-100"
    />

    <ul
      role="listbox"
      aria-label="Zonas horarias disponibles"
      class="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-[#283a59]/60 dark:bg-[#0f1523]"
    >
      <li v-for="zone in filteredZones" :key="zone" role="none">
        <button
          type="button"
          role="option"
          data-testid="timezone-option"
          :aria-selected="zone === selectedTimezone"
          class="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold min-h-[44px] transition-colors active:scale-95"
          :class="
            zone === selectedTimezone
              ? 'bg-[#1B3E9B]/10 text-[#1B3E9B] dark:bg-sky-500/15 dark:text-sky-300'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162032]'
          "
          @click="selectZone(zone)"
        >
          <span class="break-all">{{ displayZone(zone) }}</span>
          <UIcon
            v-if="zone === selectedTimezone"
            name="i-heroicons-check"
            class="h-4 w-4 shrink-0"
          />
        </button>
      </li>
    </ul>

    <p
      v-if="filteredZones.length === 0"
      class="text-xs font-medium text-slate-500 dark:text-slate-400"
    >
      Ninguna zona horaria coincide con «{{ search }}».
    </p>
  </div>
</template>
