import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterLinkStub, flushPromises, mount } from '@vue/test-utils';

import { useAuthStore } from '../store/auth';
import DashboardView from './DashboardView.vue';
import type { Account } from '../../core/entities/Account';
import type { Category } from '../../core/entities/Category';
import { useExchangeRateStore } from '../store/exchange-rates';
import { ApiClient } from '../../infrastructure/api/api-client';
import type { Transaction } from '../../core/entities/Transaction';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const account: Account = {
  id: 'acc-1',
  userId: 'u1',
  name: 'Cuenta',
  type: 'CHECKING',
  balance: 1000,
  currency: 'USD',
  createdAt: '',
  updatedAt: '',
};

const category: Category = {
  id: 'cat-1',
  userId: 'u1',
  name: 'Casa',
  type: 'EXPENSE',
  createdAt: '',
  updatedAt: '',
};

const now = new Date().toISOString();

const transactions: Transaction[] = [
  {
    id: 't-income',
    userId: 'u1',
    accountId: 'acc-1',
    amount: 1000,
    type: 'INCOME',
    date: now,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 't-expense',
    userId: 'u1',
    accountId: 'acc-1',
    categoryId: 'cat-1',
    amount: 300,
    type: 'EXPENSE',
    date: now,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 't-reimb',
    userId: 'u1',
    accountId: 'acc-1',
    categoryId: 'cat-1',
    amount: 100,
    type: 'REIMBURSEMENT',
    settlementId: 'st-1',
    date: now,
    createdAt: now,
    updatedAt: now,
  },
];

describe('DashboardView REIMBURSEMENT handling', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.clearAllMocks();
    useExchangeRateStore().baseCurrency = 'USD';
    const auth = useAuthStore();
    auth.accessToken = 'token-1';
    auth.user = {
      id: 'u1',
      email: 'daniel@example.com',
      name: 'Daniel',
      role: 'USER',
      timezone: 'UTC',
      createdAt: '',
    };

    vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/accounts?userId=u1') return [account] as never;
      if (endpoint === '/categories?userId=u1') return [category] as never;
      if (endpoint === '/budgets?userId=u1') return [] as never;
      if (endpoint === '/subscriptions?userId=u1') return [] as never;
      if (endpoint === '/transactions?userId=u1') return transactions as never;
      if (endpoint === '/loans/user/u1') return [] as never;
      return [] as never;
    });
  });

  it('excludes REIMBURSEMENT from income, nets it from expenses and renders it as Reembolso', async () => {
    const wrapper = mount(DashboardView, {
      global: {
        stubs: {
          AppLayout: { template: '<div><slot /></div>' },
          CategoryDonutChart: true,
          UrgentRemindersBanner: true,
          PaySubscriptionModal: true,
          CreateTransactionModal: true,
          RouterLink: RouterLinkStub,
          UIcon: true,
          UButton: true,
          CashflowSummaryCard: {
            props: ['metrics'],
            template:
              '<div data-testid="cashflow">{{ metrics.totalIncome }}|{{ metrics.totalExpenses }}</div>',
          },
        },
      },
    });
    await flushPromises();

    expect(wrapper.get('[data-testid="cashflow"]').text()).toBe('1000|200');
    expect(wrapper.text()).toContain('Reembolso');
  });
});
