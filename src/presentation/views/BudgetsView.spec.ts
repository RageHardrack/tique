import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BudgetsView from './BudgetsView.vue';
import { useAuthStore } from '../store/auth';
import { ApiClient } from '../../infrastructure/api/api-client';
import { CurrencyFormatter } from '../../core/services/CurrencyFormatter';
import type { RecurringIncome } from '../../core/entities/RecurringIncome';
import type { Subscription } from '../../core/entities/Subscription';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const layoutStub = {
  template: '<div><slot /></div>',
};

const now = new Date();
const CURRENT_MONTH_KEY = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

const income: RecurringIncome = {
  id: 'ri-1',
  userId: 'u1',
  accountId: 'acc-1',
  categoryId: null,
  name: 'Sueldo mensual',
  amount: 1500,
  isEstimated: false,
  currency: 'USD',
  frequency: 'MONTHLY',
  customIntervalDays: null,
  nextDueDate: `${CURRENT_MONTH_KEY}-05`,
  isActive: true,
  createdAt: '',
  updatedAt: '',
};

const subscription: Subscription = {
  id: 'sub-1',
  userId: 'u1',
  accountId: 'acc-1',
  categoryId: null,
  name: 'Gimnasio',
  amount: 40,
  currency: 'USD',
  frequency: 'MONTHLY',
  customIntervalDays: null,
  nextDueDate: `${CURRENT_MONTH_KEY}-08`,
  isActive: true,
  createdAt: '',
  updatedAt: '',
};

function mountView() {
  return mount(BudgetsView, {
    global: { stubs: { AppLayout: layoutStub } },
  });
}

describe('BudgetsView.vue (criteria 23, 24)', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.clearAllMocks();

    const auth = useAuthStore();
    auth.user = {
      id: 'u1',
      email: 'd@l.local',
      name: 'Daniel',
      role: 'USER',
      timezone: 'UTC',
      createdAt: '',
    };
    auth.accessToken = 'token-1';

    vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/accounts?userId=u1') {
        return [
          {
            id: 'acc-1',
            userId: 'u1',
            name: 'Cuenta Sueldo',
            type: 'CHECKING',
            balance: 0,
            currency: 'USD',
            createdAt: '',
            updatedAt: '',
          },
        ] as never;
      }
      if (endpoint === '/categories?userId=u1') return [] as never;
      if (endpoint === '/budgets?userId=u1') return [] as never;
      if (endpoint === '/transactions?userId=u1') return [] as never;
      if (endpoint === '/subscriptions?userId=u1') return [subscription] as never;
      if (endpoint === '/recurring-incomes') return [income] as never;
      if (endpoint === '/savings-goals') return [] as never;
      if (endpoint === '/loans/user/u1') return [] as never;
      return [] as never;
    });
  });

  it('loads subscriptions, recurring incomes, goals, loans and accounts for the plan', async () => {
    const wrapper = mountView();
    await flushPromises();

    expect(ApiClient.get).toHaveBeenCalledWith('/accounts?userId=u1');
    expect(ApiClient.get).toHaveBeenCalledWith('/subscriptions?userId=u1');
    expect(ApiClient.get).toHaveBeenCalledWith('/recurring-incomes', 'token-1');
    expect(ApiClient.get).toHaveBeenCalledWith('/savings-goals', 'token-1');
    expect(ApiClient.get).toHaveBeenCalledWith('/loans/user/u1', 'token-1');

    expect(wrapper.text()).toContain('Plan del mes —');
    expect(wrapper.text()).toContain('Sueldo mensual');
    expect(wrapper.text()).toContain('Suscripciones sin categoría');
    expect(wrapper.text()).toContain(
      CurrencyFormatter.format(40, 'USD'),
    );
  });
});
