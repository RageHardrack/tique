import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '../../store/auth';
import type { Account } from '../../../core/entities/Account';
import type { Category } from '../../../core/entities/Category';
import { useExchangeRateStore } from '../../store/exchange-rates';
import RecurringIncomesSection from './RecurringIncomesSection.vue';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';

const accounts: Account[] = [
  {
    id: 'acc-1',
    userId: 'u1',
    name: 'Cuenta Sueldo',
    type: 'CHECKING',
    balance: 100,
    currency: 'PEN',
    createdAt: '',
    updatedAt: '',
  },
];

const categories: Category[] = [
  {
    id: 'cat-income',
    userId: 'u1',
    name: 'Sueldo',
    type: 'INCOME',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-food',
    userId: 'u1',
    name: 'Comida',
    type: 'EXPENSE',
    createdAt: '',
    updatedAt: '',
  },
];

function makeIncome(overrides: Partial<RecurringIncome> = {}): RecurringIncome {
  return {
    id: 'ri-1',
    userId: 'u1',
    accountId: 'acc-1',
    categoryId: 'cat-income',
    name: 'Sueldo mensual',
    amount: 1000,
    isEstimated: false,
    currency: 'PEN',
    frequency: 'MONTHLY',
    customIntervalDays: null,
    nextDueDate: '2026-12-01',
    isActive: true,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function mountSection(
  incomes: RecurringIncome[],
  baseCurrency: 'USD' | 'PEN' = 'PEN',
) {
  return mount(RecurringIncomesSection, {
    props: {
      recurringIncomes: incomes,
      accounts,
      categories,
      baseCurrency,
      isLoading: false,
    },
  });
}

describe('RecurringIncomesSection.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    const rateStore = useExchangeRateStore();
    rateStore.rates = { USD: 1, PEN: 3.5, VES: 790 };
    const auth = useAuthStore();
    auth.user = {
      id: 'u1',
      email: 'd@l.local',
      name: 'Daniel',
      role: 'USER',
      timezone: 'UTC',
      createdAt: '',
    };
  });

  it('shows the empty state copy when there are no recurring incomes', () => {
    const wrapper = mountSection([]);

    expect(wrapper.text()).toContain('Ingresos recurrentes');
    expect(wrapper.text()).toContain('Aún no tienes ingresos recurrentes');
  });

  it('renders the Fijo and Estimado badges and the next receipt date', () => {
    const wrapper = mountSection([
      makeIncome({ id: 'ri-fijo', isEstimated: false, name: 'Sueldo' }),
      makeIncome({ id: 'ri-est', isEstimated: true, name: 'Freelance' }),
    ]);

    const text = wrapper.text();
    expect(text).toContain('Sueldo');
    expect(text).toContain('Freelance');
    expect(text).toContain('Fijo');
    expect(text).toContain('Estimado');
    expect(text).toContain('Próximo cobro');
    expect(
      wrapper.find('[data-testid="recurring-income-badge-ri-est"]').text(),
    ).toBe('Estimado');
    expect(
      wrapper.find('[data-testid="recurring-income-badge-ri-fijo"]').text(),
    ).toBe('Fijo');
  });

  it('shows the approximate converted amount when the currency differs from the base', () => {
    const wrapper = mountSection(
      [makeIncome({ id: 'ri-usd', currency: 'USD', amount: 100 })],
      'PEN',
    );

    expect(wrapper.text()).toContain('100.00');
    expect(wrapper.text()).toContain('≈');
    expect(wrapper.text()).toContain('350.00');
  });

  it('does not show a converted amount when the currency matches the base', () => {
    const wrapper = mountSection(
      [makeIncome({ currency: 'PEN', amount: 150 })],
      'PEN',
    );

    expect(wrapper.text()).toContain('150.00');
    expect(wrapper.text()).not.toContain('≈');
  });

  it('emits receive, edit and delete for a row', async () => {
    const wrapper = mountSection([makeIncome({ id: 'ri-1' })]);

    await wrapper
      .get('[data-testid="recurring-income-receive-ri-1"]')
      .trigger('click');
    expect(wrapper.emitted('receive')?.[0]).toEqual(['ri-1']);

    await wrapper
      .get('[data-testid="recurring-income-edit-ri-1"]')
      .trigger('click');
    expect(wrapper.emitted('edit')).toBeUndefined();

    await wrapper
      .get('[data-testid="recurring-income-delete-ri-1"]')
      .trigger('click');
    expect(wrapper.emitted('delete')?.[0]).toEqual(['ri-1']);
  });
});
