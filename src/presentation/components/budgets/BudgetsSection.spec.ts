import { nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';

import { useAuthStore } from '../../store/auth';
import type { Category } from '../../../core/entities/Category';
import type { Transaction } from '../../../core/entities/Transaction';
import type { Budget } from '../../../core/entities/Budget';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import { MONTH_ROLLOVER_INTERVAL_MS } from '../../composables/useCurrentMonthKey';
import BudgetsSection from './BudgetsSection.vue';

const wrappers: Array<{ unmount: () => void }> = [];

beforeEach(() => {
  setActivePinia(createPinia());
});

afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount());
  wrappers.length = 0;
  vi.useRealTimers();
});

function signIn(timezone: string | null): void {
  useAuthStore().user = {
    id: 'user-1',
    email: 'user@example.com',
    role: 'USER',
    timezone,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('BudgetsSection.vue', () => {
  it('counts current-month spending but excludes a previous-month expense', () => {
    signIn('UTC');
    const now = new Date();
    const currentMonthDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15),
    ).toISOString();
    const previousMonthDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15),
    ).toISOString();
    const categories: Category[] = [
      {
        id: 'cat-food',
        userId: 'user-1',
        name: 'Comida',
        type: 'EXPENSE',
        createdAt: '',
        updatedAt: '',
      },
    ];
    const transactions: Transaction[] = [
      {
        id: 'tx-previous',
        userId: 'user-1',
        accountId: 'account-1',
        categoryId: 'cat-food',
        amount: 900,
        type: 'EXPENSE',
        date: previousMonthDate,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx-current',
        userId: 'user-1',
        accountId: 'account-1',
        categoryId: 'cat-food',
        amount: 100,
        type: 'EXPENSE',
        date: currentMonthDate,
        createdAt: '',
        updatedAt: '',
      },
    ];
    const budgets: Budget[] = [
      {
        id: 'budget-food',
        userId: 'user-1',
        categoryId: 'cat-food',
        amount: 1000,
        currency: 'USD',
        period: 'MONTHLY',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const wrapper = mount(BudgetsSection, {
      props: {
        budgets,
        categories,
        transactions,
        accountsCurrencyMap: { 'account-1': 'USD' },
        baseCurrency: 'USD',
        convertFn: (amount: number) => amount,
      },
    });
    wrappers.push(wrapper);

    const spentAmount = wrapper.findAll('strong')[0];
    expect(spentAmount.text()).toBe(CurrencyFormatter.format(100, 'USD'));
  });

  it('updates displayed spending when the current month rolls over', async () => {
    signIn('UTC');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-31T23:00:00Z'));

    const categories: Category[] = [
      {
        id: 'cat-food',
        userId: 'user-1',
        name: 'Comida',
        type: 'EXPENSE',
        createdAt: '',
        updatedAt: '',
      },
    ];
    const transactions: Transaction[] = [
      {
        id: 'tx-october',
        userId: 'user-1',
        accountId: 'account-1',
        categoryId: 'cat-food',
        amount: 100,
        type: 'EXPENSE',
        date: '2026-10-15T12:00:00Z',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx-november',
        userId: 'user-1',
        accountId: 'account-1',
        categoryId: 'cat-food',
        amount: 275,
        type: 'EXPENSE',
        date: '2026-11-15T12:00:00Z',
        createdAt: '',
        updatedAt: '',
      },
    ];
    const budgets: Budget[] = [
      {
        id: 'budget-food',
        userId: 'user-1',
        categoryId: 'cat-food',
        amount: 1000,
        currency: 'USD',
        period: 'MONTHLY',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const wrapper = mount(BudgetsSection, {
      props: {
        budgets,
        categories,
        transactions,
        accountsCurrencyMap: { 'account-1': 'USD' },
        baseCurrency: 'USD',
        convertFn: (amount: number) => amount,
      },
    });
    wrappers.push(wrapper);

    const spentAmount = wrapper.findAll('strong')[0];
    expect(spentAmount.text()).toBe(CurrencyFormatter.format(100, 'USD'));

    vi.setSystemTime(new Date('2026-11-01T00:30:00Z'));
    vi.advanceTimersByTime(MONTH_ROLLOVER_INTERVAL_MS);
    await nextTick();

    expect(spentAmount.text()).toBe(CurrencyFormatter.format(275, 'USD'));
    expect(spentAmount.text()).not.toBe(CurrencyFormatter.format(100, 'USD'));
  });

  it('rolls over at local midnight of the session user zone', async () => {
    signIn('America/Lima');
    vi.useFakeTimers();
    // 2026-11-01T04:30Z is October 31 at 23:30 in Lima.
    vi.setSystemTime(new Date('2026-11-01T04:30:00Z'));

    const categories: Category[] = [
      {
        id: 'cat-food',
        userId: 'user-1',
        name: 'Comida',
        type: 'EXPENSE',
        createdAt: '',
        updatedAt: '',
      },
    ];
    const transactions: Transaction[] = [
      {
        id: 'tx-october',
        userId: 'user-1',
        accountId: 'account-1',
        categoryId: 'cat-food',
        amount: 100,
        type: 'EXPENSE',
        date: '2026-10-15T12:00:00Z',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'tx-november',
        userId: 'user-1',
        accountId: 'account-1',
        categoryId: 'cat-food',
        amount: 275,
        type: 'EXPENSE',
        date: '2026-11-15T12:00:00Z',
        createdAt: '',
        updatedAt: '',
      },
    ];
    const budgets: Budget[] = [
      {
        id: 'budget-food',
        userId: 'user-1',
        categoryId: 'cat-food',
        amount: 1000,
        currency: 'USD',
        period: 'MONTHLY',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const wrapper = mount(BudgetsSection, {
      props: {
        budgets,
        categories,
        transactions,
        accountsCurrencyMap: { 'account-1': 'USD' },
        baseCurrency: 'USD',
        convertFn: (amount: number) => amount,
      },
    });
    wrappers.push(wrapper);

    const spentAmount = wrapper.findAll('strong')[0];
    expect(spentAmount.text()).toBe(CurrencyFormatter.format(100, 'USD'));

    vi.setSystemTime(new Date('2026-11-01T05:00:00Z'));
    vi.advanceTimersByTime(MONTH_ROLLOVER_INTERVAL_MS);
    await nextTick();

    expect(spentAmount.text()).toBe(CurrencyFormatter.format(275, 'USD'));
  });
});
