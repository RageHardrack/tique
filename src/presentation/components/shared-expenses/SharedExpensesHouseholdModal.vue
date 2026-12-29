<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import SharedExpensesDialog from './SharedExpensesDialog.vue';
interface Props {
  open: boolean;
  error?: string | null;
}

const props = withDefaults(defineProps<Props>(), {
  error: null,
});

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'submit', name: string): void;
}>();

const name = ref('');
const localError = ref<string | null>(null);

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value),
});

watch(
  () => props.open,
  (open) => {
    if (open) {
      name.value = '';
      localError.value = null;
    }
  },
);

function handleSubmit() {
  localError.value = null;
  if (!name.value.trim()) {
    localError.value = 'El nombre del hogar es requerido';
    return;
  }
  emit('submit', name.value.trim());
}
</script>

<template>
  <SharedExpensesDialog :open="isOpen" title="Crear hogar" @update:open="isOpen = $event">
      <form data-testid="household-form" class="space-y-4" @submit.prevent="handleSubmit">
        <label class="block space-y-1.5 text-sm">
          <span class="font-semibold text-slate-700 dark:text-slate-200">
            Nombre del hogar
          </span>
          <input
            v-model="name"
            data-testid="household-name-input"
            type="text"
            class="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
          />
        </label>

        <p
          v-if="localError || error"
          role="alert"
          class="rounded-xl bg-red-500/10 border border-red-500/30 p-2.5 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          {{ localError || error }}
        </p>

        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-[#283a59] text-sm font-semibold"
            @click="isOpen = false"
          >
            Cancelar
          </button>
          <button
            type="submit"
            class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-sm font-bold"
          >
            Crear hogar
          </button>
        </div>
      </form>
    </SharedExpensesDialog>
</template>
