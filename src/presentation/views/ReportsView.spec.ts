import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ReportsView from './ReportsView.vue';
import { useAuthStore } from '../store/auth';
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

describe('ReportsView REIMBURSEMENT handling', () => {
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
      if (endpoint === '/transactions?userId=u1') return transactions as never;
      return [] as never;
    });
  });

  it('nets REIMBURSEMENT from expense totals and renders it as Reembolso, never Transferencia', async () => {
    const wrapper = mount(ReportsView, {
      global: {
        stubs: {
          AppLayout: { template: '<div><slot /></div>' },
          DateRangeSelector: true,
          IncomeVsExpenseTrend: true,
          CategoryDonutChart: true,
          UIcon: true,
          UButton: true,
          ReportSummaryCards: {
            props: ['totalIncome', 'totalExpenses'],
            template:
              '<div data-testid="summary">{{ totalIncome }}|{{ totalExpenses }}</div>',
          },
        },
      },
    });
    await flushPromises();

    expect(wrapper.get('[data-testid="summary"]').text()).toBe('1000|200');
    expect(wrapper.text()).toContain('Reembolso');
  });
});
