import { effectScope, nextTick, type EffectScope } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../store/auth';
import type { User } from '../../core/entities/User';
import {
  MONTH_ROLLOVER_INTERVAL_MS,
  toMonthKey,
  useCurrentMonthKey,
} from './useCurrentMonthKey';

const scopes: EffectScope[] = [];
let originalVisibilityStateDescriptor: PropertyDescriptor | undefined;
let visibilityStateWasOverridden = false;

beforeEach(() => {
  setActivePinia(createPinia());
});

afterEach(() => {
  scopes.forEach((scope) => scope.stop());
  scopes.length = 0;

  if (visibilityStateWasOverridden) {
    if (originalVisibilityStateDescriptor) {
      Object.defineProperty(
        document,
        'visibilityState',
        originalVisibilityStateDescriptor,
      );
    } else {
      Reflect.deleteProperty(document, 'visibilityState');
    }
    originalVisibilityStateDescriptor = undefined;
    visibilityStateWasOverridden = false;
  }

  vi.useRealTimers();
});

function signIn(timezone: string | null): void {
  const user: User = {
    id: 'user-1',
    email: 'user@example.com',
    role: 'USER',
    timezone,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  useAuthStore().user = user;
}

function createMonthKeyScope(options?: { intervalMs?: number }) {
  const scope = effectScope();
  scopes.push(scope);
  const result = scope.run(() => useCurrentMonthKey(options));

  if (!result) {
    throw new Error('Could not create a current month key scope');
  }

  return result;
}

// 2026-11-01T04:30Z is October 31 at 23:30 in Lima and November 1 at 00:30 in
// Caracas: the instant the two users must disagree about.
const BOUNDARY_INSTANT = new Date('2026-11-01T04:30:00.000Z');

describe('useCurrentMonthKey', () => {
  it('projects the month of the instant in the given zone', () => {
    expect(toMonthKey(new Date('2026-10-31T23:59:59Z'), 'UTC')).toEqual({
      year: 2026,
      month: 10,
      key: '2026-10',
    });
    expect(toMonthKey(BOUNDARY_INSTANT, 'America/Lima')).toEqual({
      year: 2026,
      month: 10,
      key: '2026-10',
    });
    expect(toMonthKey(BOUNDARY_INSTANT, 'America/Caracas')).toEqual({
      year: 2026,
      month: 11,
      key: '2026-11',
    });
    expect(toMonthKey(BOUNDARY_INSTANT, null)).toEqual({
      year: 2026,
      month: 11,
      key: '2026-11',
    });
  });

  it('keeps the UTC month when the user has no zone', () => {
    signIn(null);
    vi.useFakeTimers();
    vi.setSystemTime(BOUNDARY_INSTANT);

    const { month, timezone } = createMonthKeyScope({ intervalMs: 1_000 });

    expect(timezone.value).toBe('UTC');
    expect(month.value.key).toBe('2026-11');
  });

  it('reads the month of the session user zone', () => {
    signIn('America/Lima');
    vi.useFakeTimers();
    vi.setSystemTime(BOUNDARY_INSTANT);

    const { month, timezone } = createMonthKeyScope({ intervalMs: 1_000 });

    expect(timezone.value).toBe('America/Lima');
    expect(month.value.key).toBe('2026-10');
  });

  it('rolls over at local midnight of the user zone, not at UTC midnight', () => {
    signIn('America/Lima');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-01T04:59:59.000Z'));

    const { month } = createMonthKeyScope({ intervalMs: 1_000 });
    expect(month.value.key).toBe('2026-10');

    vi.setSystemTime(new Date('2026-11-01T05:00:00.000Z'));
    vi.advanceTimersByTime(1_000);

    expect(month.value.key).toBe('2026-11');
  });

  it('preserves month identity within a month and replaces it on rollover', () => {
    signIn('America/Lima');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-31T04:00:00Z'));

    const { month } = createMonthKeyScope({ intervalMs: 1_000 });
    const october = month.value;

    vi.advanceTimersByTime(1_000);
    expect(month.value).toBe(october);

    vi.setSystemTime(new Date('2026-11-01T05:00:00Z'));
    vi.advanceTimersByTime(1_000);
    expect(month.value).not.toBe(october);
    expect(month.value.key).toBe('2026-11');
  });

  it('refreshes on an interval after the system time advances', () => {
    signIn('America/Lima');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-01T04:59:59Z'));

    const { month } = createMonthKeyScope({ intervalMs: 1_000 });

    vi.setSystemTime(new Date('2026-11-01T05:00:00Z'));
    vi.advanceTimersByTime(1_000);

    expect(month.value.key).toBe('2026-11');
  });

  it('follows a zone change in the session user store', async () => {
    signIn('America/Lima');
    vi.useFakeTimers();
    vi.setSystemTime(BOUNDARY_INSTANT);

    const { month } = createMonthKeyScope({
      intervalMs: MONTH_ROLLOVER_INTERVAL_MS,
    });
    expect(month.value.key).toBe('2026-10');

    signIn('America/Caracas');
    await nextTick();

    expect(month.value.key).toBe('2026-11');
  });

  it('refreshes when the document becomes visible without relying on its interval', async () => {
    signIn('America/Lima');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-15T12:00:00Z'));

    const { month, refresh } = createMonthKeyScope({
      intervalMs: MONTH_ROLLOVER_INTERVAL_MS,
    });
    expect(typeof refresh).toBe('function');
    expect(month.value.key).toBe('2026-10');

    originalVisibilityStateDescriptor = Object.getOwnPropertyDescriptor(
      document,
      'visibilityState',
    );
    visibilityStateWasOverridden = true;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await nextTick();

    vi.setSystemTime(new Date('2026-11-01T05:30:00Z'));
    expect(month.value.key).toBe('2026-10');

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await nextTick();

    expect(month.value.key).toBe('2026-11');

    vi.setSystemTime(new Date('2026-12-01T05:30:00Z'));
    refresh();
    expect(month.value.key).toBe('2026-12');
  });
});
