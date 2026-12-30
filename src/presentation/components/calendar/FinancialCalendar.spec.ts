import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import type { User } from '../../../core/entities/User';
import FinancialCalendar from './FinancialCalendar.vue';

// A fixed mid-month instant, so the calendar never depends on the machine clock.
const MID_MONTH_INSTANT = new Date('2026-10-15T12:00:00.000Z');
// 23:30 on October 31 in Lima, 00:30 on November 1 in Caracas and in UTC.
const BOUNDARY_INSTANT = new Date('2026-11-01T04:30:00.000Z');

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

function mountCalendar(options?: {
  timezone?: string | null;
  instant?: Date;
  nextDueDate?: string;
}) {
  vi.useFakeTimers();
  vi.setSystemTime(options?.instant ?? MID_MONTH_INSTANT);
  signIn(options?.timezone === undefined ? 'UTC' : options.timezone);

  return mount(FinancialCalendar, {
    props: {
      subscriptions: [
        {
          id: 'sub-1',
          userId: 'user-1',
          name: 'Netflix',
          amount: 15.99,
          currency: 'USD',
          frequency: 'MONTHLY' as const,
          nextDueDate: options?.nextDueDate ?? '2026-10-15T00:00:00.000Z',
          categoryId: 'cat-1',
          accountId: 'acc-1',
          isActive: true,
          createdAt: MID_MONTH_INSTANT.toISOString(),
          updatedAt: MID_MONTH_INSTANT.toISOString(),
        },
      ],
      loans: [],
      accounts: [],
      baseCurrency: 'USD',
    },
    global: {
      stubs: {
        UIcon: true,
        UButton: true,
        USlideover: {
          template:
            '<div v-if="open" data-testid="calendar-slideover"><slot /><slot name="content" /></div>',
          props: ['open'],
        },
      },
    },
  });
}

describe('FinancialCalendar.vue - Canonical 7-Day Responsive Grid', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders standard 7 weekday headers for Monday through Sunday', () => {
    const wrapper = mountCalendar();

    const weekdayHeaders = wrapper.findAll('[data-testid="weekday-header"]');
    expect(weekdayHeaders).toHaveLength(7);
    const headersText = weekdayHeaders.map((h) => h.text());
    expect(headersText).toEqual([
      'Lun',
      'Mar',
      'Mié',
      'Jue',
      'Vie',
      'Sáb',
      'Dom',
    ]);
  });

  it('calculates leading day offset for the 1st day of the month', () => {
    const wrapper = mountCalendar();

    const vm = wrapper.vm as any;
    expect(typeof vm.firstDayOffset).toBe('number');
    expect(vm.firstDayOffset).toBeGreaterThanOrEqual(0);
    expect(vm.firstDayOffset).toBeLessThan(7);
  });

  it('displays indicator dots on days with scheduled events', () => {
    const wrapper = mountCalendar();

    const eventIndicators = wrapper.findAll('[data-testid="day-event-dot"]');
    expect(eventIndicators.length).toBeGreaterThan(0);
  });

  describe("initial month in the user's time zone (S1)", () => {
    it('opens October for a Lima user, where November has not started', () => {
      const wrapper = mountCalendar({
        timezone: 'America/Lima',
        instant: BOUNDARY_INSTANT,
        nextDueDate: '2026-10-31T00:00:00.000Z',
      });

      expect(wrapper.get('h2').text()).toBe('Octubre 2026');
    });

    it('opens November for a Caracas user and for a user without a zone', () => {
      for (const timezone of ['America/Caracas', null]) {
        const wrapper = mountCalendar({
          timezone,
          instant: BOUNDARY_INSTANT,
          nextDueDate: '2026-11-01T00:00:00.000Z',
        });

        expect(wrapper.get('h2').text()).toBe('Noviembre 2026');
      }
    });
  });
});
