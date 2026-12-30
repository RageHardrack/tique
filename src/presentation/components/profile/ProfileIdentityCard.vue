<script setup lang="ts">
interface Props {
  name?: string | null;
  email: string;
}

defineProps<Props>();
</script>

<template>
  <section
    class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#283a59]/60 dark:bg-[#162032]"
  >
    <h2
      class="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
    >
      <UIcon
        name="i-heroicons-user-circle"
        class="h-5 w-5 text-[#1B3E9B] dark:text-sky-400"
      />
      Cuenta
    </h2>

    <dl class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <dt
          class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          Nombre
        </dt>
        <dd
          data-testid="profile-name"
          class="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 break-words"
        >
          {{ name || 'Sin nombre' }}
        </dd>
      </div>

      <div>
        <dt
          class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          Correo electrónico
        </dt>
        <dd
          data-testid="profile-email"
          class="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 break-all"
        >
          {{ email }}
        </dd>
      </div>
    </dl>

    <p class="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
      El nombre y el correo se administran desde la cuenta de acceso, así que
      aquí solo se muestran.
    </p>
  </section>
</template>
