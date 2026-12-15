import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import BudgetsSection from './BudgetsSection.vue';
import type { Budget } from '../../../core/entities/Budget';
import type { Category } from '../../../core/entities/Category';
import type { Transaction } from '../../../core/entities/Transaction';
import type { SupportedCurrency } from '../../../core/entities/Account';
import { CurrencyConverter } from '../../../core/services/CurrencyConverter';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import { MONTH_ROLLOVER_INTERVAL_MS } from '../../composables/useCurrentMonthKey';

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

function tabButton(
  wrapper: {
    findAll: (
      s: string,
    ) => Array<{ text: () => string; trigger: (e: string) => Promise<void> }>;
  },
  text: string,
) {
  const button = wrapper
    .findAll('button')
    .find((candidate) => candidate.text().includes(text));
  if (!button) throw new Error(`tab not found: ${text}`);
  return button;
}

async function showCategoriesTab(wrapper: {
  findAll: (
    s: string,
  ) => Array<{ text: () => string; trigger: (e: string) => Promise<void> }>;
}): Promise<void> {
  await tabButton(wrapper, 'Límites por Categoría').trigger('click');
}

describe('BudgetsSection.vue', () => {
  it('counts current-month spending but excludes a previous-month expense', async () => {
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
    await showCategoriesTab(wrapper);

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
    await showCategoriesTab(wrapper);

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
    await showCategoriesTab(wrapper);

    const spentAmount = wrapper.findAll('strong')[0];
    expect(spentAmount.text()).toBe(CurrencyFormatter.format(100, 'USD'));

    vi.setSystemTime(new Date('2026-11-01T05:00:00Z'));
    vi.advanceTimersByTime(MONTH_ROLLOVER_INTERVAL_MS);
    await nextTick();

    expect(spentAmount.text()).toBe(CurrencyFormatter.format(275, 'USD'));
  });

  it('opens on the Plan tab as the first tab and keeps the existing tabs working (criteria 23, 24)', async () => {
    signIn('UTC');
    const wrapper = mount(BudgetsSection, {
      props: {
        budgets: [],
        categories: [],
        transactions: [],
        accountsCurrencyMap: {},
        baseCurrency: 'USD' as const,
        convertFn: (amount: number) => amount,
      },
    });
    wrappers.push(wrapper);

    const tabs = wrapper.findAll('button').filter((button) => {
      const label = button.text();
      return (
        label.includes('Plan') ||
        label.includes('Límites por Categoría') ||
        label.includes('Regla 50/30/20')
      );
    });
    expect(tabs[0].text()).toContain('Plan');
    expect(tabs[1].text()).toContain('Límites por Categoría');
    expect(tabs[2].text()).toContain('Regla 50/30/20');

    expect(wrapper.text()).toContain('Plan del mes —');
    expect(wrapper.text()).toContain('Ya contado en tus categorías');
    expect(wrapper.text()).toContain('Ingresos esperados');

    await tabButton(wrapper, 'Regla 50/30/20').trigger('click');
    expect(wrapper.text()).toContain('Planificación Mensual — Regla 50/30/20');

    await tabButton(wrapper, 'Límites por Categoría').trigger('click');
    expect(wrapper.text()).toContain('No tienes presupuestos activos');
    expect(wrapper.text()).toContain('Nuevo Presupuesto');
  });

  it('passes the plan expected income and conversion inputs to the 50/30/20 panel (criteria 28, 30)', async () => {
    signIn('UTC');
    const now = new Date();
    const nextMonthDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    );
    const nextYear = nextMonthDate.getUTCFullYear();
    const nextMonth = nextMonthDate.getUTCMonth() + 1;
    const nextMonthKey = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;

    const wrapper = mount(BudgetsSection, {
      props: {
        budgets: [
          {
            id: 'b-rent',
            userId: 'user-1',
            categoryId: 'cat-rent',
            amount: 300,
            currency: 'USD',
            period: 'MONTHLY',
            createdAt: '',
            updatedAt: '',
          },
        ],
        categories: [
          {
            id: 'cat-rent',
            userId: 'user-1',
            name: 'Alquiler',
            type: 'EXPENSE',
            budgetGroup: 'NEEDS',
            createdAt: '',
            updatedAt: '',
          },
        ],
        transactions: [],
        recurringIncomes: [
          {
            id: 'ri-future',
            userId: 'user-1',
            accountId: 'acc-1',
            categoryId: null,
            name: 'Sueldo',
            amount: 2000,
            isEstimated: false,
            currency: 'PEN',
            frequency: 'MONTHLY',
            customIntervalDays: null,
            nextDueDate: `${nextMonthKey}-05`,
            isActive: true,
            createdAt: '',
            updatedAt: '',
          },
        ],
        accountsCurrencyMap: {},
        baseCurrency: 'PEN',
        convertFn: (amount: number, from: string, to: SupportedCurrency) =>
          CurrencyConverter.convert(amount, from, to),
      },
    });
    wrappers.push(wrapper);

    await tabButton(wrapper, 'Regla 50/30/20').trigger('click');
    await wrapper.get('[aria-label="Mes siguiente"]').trigger('click');

    const text = wrapper.text();
    expect(text).toContain('Base: ingreso esperado');
    expect(text).toContain(CurrencyFormatter.format(1125, 'PEN'));
    expect(text).toContain(CurrencyFormatter.format(1000, 'PEN'));
    expect(text).toContain(CurrencyFormatter.format(600, 'PEN'));
    expect(text).toContain(CurrencyFormatter.format(400, 'PEN'));
  });
});
