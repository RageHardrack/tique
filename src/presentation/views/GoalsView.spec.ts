import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import GoalsView from './GoalsView.vue';
import { useAuthStore } from '../store/auth';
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

const now = new Date().toISOString();

const transactions: Transaction[] = [
  {
    id: 't-income-1',
    userId: 'u1',
    accountId: 'acc-1',
    amount: 1000,
    type: 'INCOME',
    date: now,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 't-income-2',
    userId: 'u1',
    accountId: 'acc-1',
    amount: 1000,
    type: 'INCOME',
    date: now,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 't-reimb',
    userId: 'u1',
    accountId: 'acc-1',
    amount: 500,
    type: 'REIMBURSEMENT',
    settlementId: 'st-1',
    date: now,
    createdAt: now,
    updatedAt: now,
  },
];

describe('GoalsView REIMBURSEMENT handling', () => {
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
      if (endpoint === '/transactions?userId=u1') return transactions as never;
      return [] as never;
    });
  });

  it('excludes REIMBURSEMENT from the average monthly income', async () => {
    const wrapper = mount(GoalsView, {
      global: {
        stubs: {
          AppLayout: { template: '<div><slot /></div>' },
          GoalCard: true,
          CreateGoalModal: true,
          DepositGoalModal: true,
          UIcon: true,
          UButton: true,
          SavingsCapacityCalculator: {
            props: ['averageHistoricalIncome'],
            template:
              '<div data-testid="avg">{{ averageHistoricalIncome }}</div>',
          },
        },
      },
    });
    await flushPromises();

    expect(wrapper.get('[data-testid="avg"]').text()).toBe('2000');
  });
});
