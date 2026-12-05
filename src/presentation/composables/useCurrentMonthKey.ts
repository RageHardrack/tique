import { computed, readonly, shallowRef, watch, type Ref } from 'vue';

import { useDocumentVisibility, useIntervalFn } from '@vueuse/core';

import { ZonedCalendar } from '../../core/services/ZonedCalendar';
import { useAuthStore } from '../store/auth';

export interface CurrentMonthKey {
  year: number;
  month: number;
  key: string;
}

export const MONTH_ROLLOVER_INTERVAL_MS = 60_000;

/**
 * Pure, zone-aware month projection used by the monthly spending services.
 * The month is the `YYYY-MM` of the instant in `user.timezone ?? 'UTC'` (S1),
 * the same rule Guilliman uses for its own monthly buckets (S4), so the app and
 * the MCP never disagree about which month a movement belongs to.
 */
export function toMonthKey(
  date: Date,
  timezone?: string | null,
): CurrentMonthKey {
  return ZonedCalendar.monthKey(date, timezone);
}

/**
 * The month the session user is living in, rolled over at the user's own local
 * midnight and recomputed when the user changes the zone in the store.
 */
export function useCurrentMonthKey(options?: {
  intervalMs?: number;
}): {
  month: Readonly<Ref<CurrentMonthKey>>;
  /** The zone the month is counted in (`user.timezone ?? 'UTC'`). */
  timezone: Readonly<Ref<string>>;
  refresh: () => void;
} {
  const authStore = useAuthStore();
  const timezone = computed(() =>
    ZonedCalendar.resolveZone(authStore.user?.timezone),
  );
  const month = shallowRef(toMonthKey(new Date(), timezone.value));

  function refresh(): void {
    const currentMonth = toMonthKey(new Date(), timezone.value);

    if (month.value.key !== currentMonth.key) {
      month.value = currentMonth;
    }
  }

  watch(timezone, () => refresh());

  useIntervalFn(refresh, options?.intervalMs ?? MONTH_ROLLOVER_INTERVAL_MS);

  const visibility = useDocumentVisibility();
  watch(visibility, (state) => {
    if (state === 'visible') {
      refresh();
    }
  });

  return {
    month: readonly(month),
    timezone: readonly(timezone),
    refresh,
  };
}
