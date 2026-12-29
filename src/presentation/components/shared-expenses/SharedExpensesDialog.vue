<script setup lang="ts">
interface Props {
  open: boolean;
  title: string;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
}>();
</script>

<template>
  <Teleport to="body">
    <div
      v-if="props.open"
      class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      :aria-label="props.title"
    >
      <section
        class="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0f1523] border border-slate-200 dark:border-[#283a59] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-xl"
      >
        <header class="flex items-center justify-between gap-3">
          <h3 class="text-base font-bold text-slate-900 dark:text-white">
            {{ props.title }}
          </h3>
          <button
            type="button"
            aria-label="Cerrar"
            class="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-[#283a59] text-lg leading-none font-bold text-slate-500 dark:text-slate-300"
            @click="emit('update:open', false)"
          >
            ×
          </button>
        </header>
        <slot />
      </section>
    </div>
  </Teleport>
</template>
