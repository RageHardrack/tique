import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../store/auth';
import DashboardView from './DashboardView.vue';
import TransactionsView from './TransactionsView.vue';
import type { Account } from '../../core/entities/Account';
import { useTransactionStore } from '../store/transactions';
import { ApiClient } from '../../infrastructure/api/api-client';
import type { Transaction } from '../../core/entities/Transaction';
import TransactionItem from '../components/transactions/TransactionItem.vue';
import CreateTransactionModal from '../components/transactions/CreateTransactionModal.vue';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const layoutStub = { template: '<div><slot /></div>' };

const account: Account = {
  id: 'acc-pen',
  userId: 'u1',
  name: 'BCP',
  type: 'CHECKING',
  balance: 1000,
  currency: 'PEN',
  createdAt: '',
  updatedAt: '',
};

const existingTx: Transaction = {
  id: 'tx-1',
  userId: 'u1',
  accountId: 'acc-pen',
  amount: 100,
  type: 'EXPENSE',
  date: '2026-11-15T12:00:00.000Z',
  note: 'Movimiento existente',
  createdAt: '',
  updatedAt: '',
};

function setupMocks() {
  vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
    if (endpoint.startsWith('/accounts')) return [account] as never;
    if (endpoint === '/transactions?userId=u1') return [existingTx] as never;
    if (endpoint.startsWith('/tax/profile')) {
      return {
        taxProfileEnabled: true,
        taxCountry: 'PE',
        taxRuc: null,
        taxPaymentCategoryId: null,
      } as never;
    }
    return [] as never;
  });
}

function setupAuth() {
  const auth = useAuthStore();
  auth.accessToken = 'token-1';
  auth.user = {
    id: 'u1',
    email: 'd@l.local',
    name: 'Daniel',
    role: 'USER',
    timezone: 'UTC',
    createdAt: '',
    taxCountry: 'PE',
    taxProfileEnabled: true,
  };
}

function mountHost(host: typeof TransactionsView | typeof DashboardView) {
  return mount(host, {
    global: {
      stubs: {
        AppLayout: layoutStub,
        RouterLink: { template: '<a><slot /></a>' },
      },
    },
    attachTo: document.body,
  });
}

async function openCreateAndSubmit(wrapper: ReturnType<typeof mountHost>) {
  await flushPromises();
  const modal = wrapper.findComponent(CreateTransactionModal);
  expect(modal.exists()).toBe(true);
  modal.vm.$emit('update:open', true);
  await flushPromises();
  await modal.vm.$nextTick();

  const vm = modal.vm as any;
  vm.form.type = 'EXPENSE';
  vm.form.accountId = 'acc-pen';
  vm.form.amount = 100;
  vm.form.date = '2026-11-15';
  await modal.vm.$nextTick();
  await vm.handleSubmit();
  await flushPromises();
}

async function openUpdateAndSubmit(wrapper: ReturnType<typeof mountHost>) {
  await flushPromises();
  const item = wrapper.findComponent(TransactionItem);
  expect(item.exists()).toBe(true);
  item.vm.$emit('edit', existingTx);
  await flushPromises();
  const modal = wrapper.findComponent(CreateTransactionModal);
  expect(modal.props('open')).toBe(true);
  expect(modal.props('transaction')).toEqual(existingTx);
  await modal.vm.$nextTick();

  const vm = modal.vm as any;
  vm.form.amount = 120;
  await modal.vm.$nextTick();
  await vm.handleSubmit();
  await flushPromises();
}

describe.each([
  ['TransactionsView', TransactionsView],
  ['DashboardView', DashboardView],
] as const)(
  '%s movement persistence (single write per save)',
  (_name, host) => {
    beforeEach(() => {
      localStorage.clear();
      document.body.innerHTML = '';
      setActivePinia(createPinia());
      vi.clearAllMocks();
      setupMocks();
      setupAuth();
    });

    it('persists a created movement exactly once', async () => {
      const wrapper = mountHost(host);
      await flushPromises();
      const transactionStore = useTransactionStore();
      const createSpy = vi
        .spyOn(transactionStore, 'createTransaction')
        .mockResolvedValue({ ...existingTx, id: 'tx-new' });

      await openCreateAndSubmit(wrapper);

      expect(createSpy).toHaveBeenCalledTimes(1);
      wrapper.unmount();
    });

    it('persists an updated movement exactly once', async () => {
      const wrapper = mountHost(host);
      await flushPromises();
      const transactionStore = useTransactionStore();
      const updateSpy = vi
        .spyOn(transactionStore, 'updateTransaction')
        .mockResolvedValue({ ...existingTx, amount: 120 });

      await openUpdateAndSubmit(wrapper);

      expect(updateSpy).toHaveBeenCalledTimes(1);
      wrapper.unmount();
    });
  },
);
