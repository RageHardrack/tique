import { createPinia, setActivePinia } from 'pinia';

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import Budget503020Panel from './Budget503020Panel.vue';
import type { Budget } from '../../../core/entities/Budget';
import type { Category } from '../../../core/entities/Category';
import type { Transaction } from '../../../core/entities/Transaction';
import type { SupportedCurrency } from '../../../core/entities/Account';
import { CurrencyConverter } from '../../../core/services/CurrencyConverter';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';
import { MonthlyPlanService } from '../../../core/services/MonthlyPlanService';
import { MONTH_ROLLOVER_INTERVAL_MS } from '../../composables/useCurrentMonthKey';

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
});

afterEach(() => {
  vi.useRealTimers();
});

function signIn(timezone: string | null): void {
  useAuthStore().user = {
    id: 'u1',
    email: 'u1@example.com',
    role: 'USER',
    timezone,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('Budget503020Panel.vue (50/30/20 Monthly Dashboard Component)', () => {
  const categories: Category[] = [
    {
      id: 'cat-rent',
      userId: 'u1',
      name: 'Alquiler',
      type: 'EXPENSE',
      budgetGroup: 'NEEDS',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'cat-fun',
      userId: 'u1',
      name: 'Salidas',
      type: 'EXPENSE',
      budgetGroup: 'WANTS',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'cat-save',
      userId: 'u1',
      name: 'Ahorro',
      type: 'EXPENSE',
      budgetGroup: 'SAVINGS',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');

  const transactions: Transaction[] = [
    {
      id: 't-inc',
      userId: 'u1',
      accountId: 'acc-1',
      amount: 5000,
      type: 'INCOME',
      date: `${year}-${month}-05T00:00:00.000Z`,
      note: 'Salario',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 't-rent',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: 'cat-rent',
      amount: 2000,
      type: 'EXPENSE',
      date: `${year}-${month}-06T00:00:00.000Z`,
      note: 'Alquiler',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const budgets: Budget[] = [
    {
      id: 'b-rent',
      userId: 'u1',
      categoryId: 'cat-rent',
      amount: 2200,
      currency: 'USD',
      period: 'MONTHLY',
      createdAt: '',
      updatedAt: '',
    },
  ];

  it('renders monthly income and 50/30/20 pillar metrics correctly', () => {
    signIn('UTC');
    const wrapper = mount(Budget503020Panel, {
      props: {
        categories,
        transactions,
        budgets,
        currency: 'USD',
      },
    });

    const text = wrapper.text();
    expect(text).toContain('Planificación Mensual — Regla 50/30/20');
    expect(text).toContain('50% Necesidades');
    expect(text).toContain('30% Deseos');
    expect(text).toContain('20% Ahorro');
    expect(text).toContain('5,000.00'); // Total Income
    expect(text).toContain('2,000.00'); // Spent in Needs
  });

  it('allows navigating months with previous and next buttons', async () => {
    signIn('UTC');
    const wrapper = mount(Budget503020Panel, {
      props: {
        categories,
        transactions,
        budgets,
        currency: 'USD',
      },
    });

    const vm = wrapper.vm as any;
    const initialMonth = vm.selectedMonth;

    vm.prevMonth();
    expect(vm.selectedMonth).toBe(initialMonth === 1 ? 12 : initialMonth - 1);

    vm.nextMonth();
    expect(vm.selectedMonth).toBe(initialMonth);
  });

  it('follows the current month when the calendar rolls over', async () => {
    signIn('UTC');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-31T23:59:00.000Z'));

    const wrapper = mount(Budget503020Panel, {
      props: { categories, transactions, budgets, currency: 'USD' },
    });

    expect(wrapper.text()).toContain('Octubre 2026');

    vi.setSystemTime(new Date('2026-11-01T00:00:00.000Z'));
    await vi.advanceTimersByTimeAsync(MONTH_ROLLOVER_INTERVAL_MS);

    expect(wrapper.text()).toContain('Noviembre 2026');
  });

  it('keeps a manually selected month when the calendar rolls over', async () => {
    signIn('UTC');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-31T23:59:00.000Z'));

    const wrapper = mount(Budget503020Panel, {
      props: { categories, transactions, budgets, currency: 'USD' },
    });

    await wrapper.get('[aria-label="Mes anterior"]').trigger('click');
    expect(wrapper.text()).toContain('Setiembre 2026');

    vi.setSystemTime(new Date('2026-11-01T00:00:00.000Z'));
    await vi.advanceTimersByTimeAsync(MONTH_ROLLOVER_INTERVAL_MS);

    expect(wrapper.text()).toContain('Setiembre 2026');
    expect(wrapper.text()).not.toContain('Noviembre 2026');
  });

  it('rolls over at local midnight of the session user zone', async () => {
    signIn('America/Lima');
    vi.useFakeTimers();
    // 2026-11-01T04:30Z is October 31 at 23:30 in Lima.
    vi.setSystemTime(new Date('2026-11-01T04:30:00.000Z'));

    const wrapper = mount(Budget503020Panel, {
      props: { categories, transactions, budgets, currency: 'USD' },
    });

    expect(wrapper.text()).toContain('Octubre 2026');

    vi.setSystemTime(new Date('2026-11-01T05:00:00.000Z'));
    await vi.advanceTimersByTimeAsync(MONTH_ROLLOVER_INTERVAL_MS);

    expect(wrapper.text()).toContain('Noviembre 2026');
  });

  it('shows Base: ingreso real when the month has actual income', () => {
    signIn('UTC');
    const monthNames = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Setiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];
    const currentMonthName = monthNames[new Date().getUTCMonth()];
    const wrapper = mount(Budget503020Panel, {
      props: { categories, transactions, budgets, currency: 'USD' },
    });

    const text = wrapper.text();
    expect(text).toContain('Base: ingreso real');
    expect(text).toContain(
      `Calculado sobre los ingresos percibidos en ${currentMonthName}.`,
    );
    expect(text).not.toContain('Calculado sobre el ingreso esperado del mes');
  });

  it('shows Base: ingreso esperado for a future month and targets match the plan (criterion 30)', async () => {
    signIn('UTC');
    const now = new Date();
    const nextMonthDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    );
    const nextYear = nextMonthDate.getUTCFullYear();
    const nextMonth = nextMonthDate.getUTCMonth() + 1;
    const nextMonthKey = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
    const expectedIncomeRow: RecurringIncome = {
      id: 'ri-future',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: null,
      name: 'Sueldo',
      amount: 2000,
      isEstimated: false,
      currency: 'USD',
      frequency: 'MONTHLY',
      customIntervalDays: null,
      nextDueDate: `${nextMonthKey}-05`,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    };
    const expectedFromPlan = MonthlyPlanService.calculate({
      year: nextYear,
      month: nextMonth,
      timezone: 'UTC',
      baseCurrency: 'USD',
      accountsCurrencyMap: { 'acc-1': 'USD' },
      convertFn: (amount, from, to) =>
        CurrencyConverter.convert(amount, from, to),
      transactions: [],
      accounts: [],
      categories: [],
      budgets: [],
      subscriptions: [],
      recurringIncomes: [expectedIncomeRow],
      goals: [],
      loans: [],
    }).summary.expectedIncome;

    const wrapper = mount(Budget503020Panel, {
      props: {
        categories,
        transactions: [],
        budgets: [],
        currency: 'USD',
        accountsCurrencyMap: { 'acc-1': 'USD' },
        convertFn: (amount: number, from: string, to: SupportedCurrency) =>
          CurrencyConverter.convert(amount, from, to),
        recurringIncomes: [expectedIncomeRow],
      },
    });

    await wrapper.get('[aria-label="Mes siguiente"]').trigger('click');

    expect(expectedFromPlan).toBe(2000);
    const text = wrapper.text();
    expect(text).toContain('Base: ingreso esperado');
    expect(text).toContain('Calculado sobre el ingreso esperado del mes');
    expect(text).not.toContain('Calculado sobre los ingresos percibidos en');
    expect(text).toContain(CurrencyFormatter.format(expectedFromPlan, 'USD'));
    expect(text).toContain(
      CurrencyFormatter.format(expectedFromPlan * 0.5, 'USD'),
    );
    expect(text).toContain(
      CurrencyFormatter.format(expectedFromPlan * 0.3, 'USD'),
    );
    expect(text).toContain(
      CurrencyFormatter.format(expectedFromPlan * 0.2, 'USD'),
    );
  });

  it('converts actual income rows with the supplied rate table, not the hardcoded defaults', () => {
    signIn('UTC');
    const liveRates = { USD: 1, PEN: 3.4, VES: 39.5 };
    const wrapper = mount(Budget503020Panel, {
      props: {
        categories,
        budgets: [],
        currency: 'USD',
        accountsCurrencyMap: { 'acc-pen': 'PEN' },
        convertFn: (amount: number, from: string, to: SupportedCurrency) =>
          CurrencyConverter.convert(amount, from, to, liveRates),
        exchangeRates: liveRates,
        transactions: [
          {
            id: 't-pen-income',
            userId: 'u1',
            accountId: 'acc-pen',
            amount: 340,
            type: 'INCOME',
            date: `${year}-${month}-05T00:00:00.000Z`,
            createdAt: '',
            updatedAt: '',
          },
        ],
      },
    });

    const text = wrapper.text();
    // 340 PEN / 3.40 = 100 USD; the hardcoded 3.75 default gives 90.67.
    expect(text).toContain('Base: ingreso real');
    expect(text).toContain(CurrencyFormatter.format(100, 'USD'));
    expect(text).not.toContain(CurrencyFormatter.format(90.67, 'USD'));
  });
});
