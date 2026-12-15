import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../store/auth';
import { useConfirm } from '../composables/useConfirm';
import type { Account } from '../../core/entities/Account';
import type { Category } from '../../core/entities/Category';
import RecurringIncomesView from './RecurringIncomesView.vue';
import { ApiClient } from '../../infrastructure/api/api-client';
import { useRecurringIncomeStore } from '../store/recurring-incomes';
import type { RecurringIncome } from '../../core/entities/RecurringIncome';
import RecurringIncomesSection from '../components/recurring-incomes/RecurringIncomesSection.vue';
import ReceiveRecurringIncomeModal from '../components/recurring-incomes/ReceiveRecurringIncomeModal.vue';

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

const income: RecurringIncome = {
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
};

function callsTo(endpoint: string): number {
  return vi
    .mocked(ApiClient.get)
    .mock.calls.filter((call) => call[0] === endpoint).length;
}

describe('RecurringIncomesView.vue (criterion 10)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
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
      if (endpoint === '/accounts?userId=u1') return accounts as never;
      if (endpoint === '/categories?userId=u1') return categories as never;
      if (endpoint === '/recurring-incomes') return [income] as never;
      return [] as never;
    });
  });

  function mountView() {
    return mount(RecurringIncomesView, {
      global: { stubs: { AppLayout: layoutStub } },
      attachTo: document.body,
    });
  }

  it('lists the recurring incomes of the user on mount', async () => {
    const wrapper = mountView();
    await flushPromises();

    expect(ApiClient.get).toHaveBeenCalledWith('/accounts?userId=u1');
    expect(ApiClient.get).toHaveBeenCalledWith('/categories?userId=u1');
    expect(ApiClient.get).toHaveBeenCalledWith('/recurring-incomes', 'token-1');
    expect(wrapper.text()).toContain('Sueldo mensual');
    expect(wrapper.text()).toContain('Fijo');
  });

  it('creates a recurring income through the store', async () => {
    const created: RecurringIncome = {
      ...income,
      id: 'ri-new',
      name: 'Freelance',
      amount: 400,
      isEstimated: true,
    };
    vi.mocked(ApiClient.post).mockResolvedValueOnce(created as never);

    const wrapper = mountView();
    await flushPromises();

    const payload = {
      accountId: 'acc-1',
      categoryId: null,
      name: 'Freelance',
      amount: 400,
      isEstimated: true,
      currency: 'PEN',
      frequency: 'MONTHLY' as const,
      customIntervalDays: null,
      nextDueDate: '2026-12-15',
    };

    wrapper.findComponent(RecurringIncomesSection).vm.$emit('create', payload);
    await flushPromises();

    expect(ApiClient.post).toHaveBeenCalledWith(
      '/recurring-incomes',
      payload,
      'token-1',
    );
    expect(
      useRecurringIncomeStore().recurringIncomes.map((r) => r.id),
    ).toContain('ri-new');
  });

  it('edits a recurring income through the store', async () => {
    const updated: RecurringIncome = {
      ...income,
      amount: 1200,
      isEstimated: true,
    };
    vi.mocked(ApiClient.put).mockResolvedValueOnce(updated as never);

    const wrapper = mountView();
    await flushPromises();

    wrapper
      .findComponent(RecurringIncomesSection)
      .vm.$emit('update', 'ri-1', { amount: 1200, isEstimated: true });
    await flushPromises();

    expect(ApiClient.put).toHaveBeenCalledWith(
      '/recurring-incomes/ri-1',
      { amount: 1200, isEstimated: true },
      'token-1',
    );
    expect(useRecurringIncomeStore().recurringIncomes[0].amount).toBe(1200);
  });

  it('asks for confirmation before deleting and removes the row on confirm', async () => {
    vi.mocked(ApiClient.delete).mockResolvedValueOnce({
      success: true,
    } as never);

    const wrapper = mountView();
    await flushPromises();

    const { state } = useConfirm();
    wrapper.findComponent(RecurringIncomesSection).vm.$emit('delete', 'ri-1');
    await flushPromises();

    expect(state.isOpen).toBe(true);
    expect(state.title).toBe('Eliminar ingreso recurrente');
    expect(ApiClient.delete).not.toHaveBeenCalled();

    state.onConfirm();
    await flushPromises();

    expect(ApiClient.delete).toHaveBeenCalledWith(
      '/recurring-incomes/ri-1',
      'token-1',
    );
    expect(useRecurringIncomeStore().recurringIncomes).toHaveLength(0);
  });

  it('keeps the row when the delete is cancelled', async () => {
    const wrapper = mountView();
    await flushPromises();

    const { state } = useConfirm();
    wrapper.findComponent(RecurringIncomesSection).vm.$emit('delete', 'ri-1');
    await flushPromises();

    state.onCancel();
    await flushPromises();

    expect(ApiClient.delete).not.toHaveBeenCalled();
    expect(useRecurringIncomeStore().recurringIncomes).toHaveLength(1);
  });

  it('opens the Registrar cobro modal for the chosen row', async () => {
    const wrapper = mountView();
    await flushPromises();

    wrapper.findComponent(RecurringIncomesSection).vm.$emit('receive', 'ri-1');
    await flushPromises();

    const modal = wrapper.findComponent(ReceiveRecurringIncomeModal);
    expect(modal.props('open')).toBe(true);
    expect(modal.props('income')).toEqual(income);
  });

  it('records a receipt through the store and refreshes accounts and transactions', async () => {
    const advanced: RecurringIncome = { ...income, nextDueDate: '2027-01-01' };
    vi.mocked(ApiClient.post).mockResolvedValueOnce({
      transactionId: 'tx-1',
      recurringIncome: advanced,
    } as never);

    const wrapper = mountView();
    await flushPromises();

    const accountsBefore = callsTo('/accounts?userId=u1');
    expect(callsTo('/transactions?userId=u1')).toBe(0);

    const payload = {
      id: 'ri-1',
      receiptDate: '2026-12-01T12:00:00.000Z',
      receivedAmount: 1000,
      accountId: 'acc-1',
      note: 'Cobro recurrente: Sueldo mensual',
    };
    wrapper
      .findComponent(ReceiveRecurringIncomeModal)
      .vm.$emit('receive', payload);
    await flushPromises();

    expect(ApiClient.post).toHaveBeenCalledWith(
      '/recurring-incomes/ri-1/receive',
      {
        receiptDate: '2026-12-01T12:00:00.000Z',
        receivedAmount: 1000,
        accountId: 'acc-1',
        note: 'Cobro recurrente: Sueldo mensual',
      },
      'token-1',
    );
    expect(useRecurringIncomeStore().recurringIncomes[0].nextDueDate).toBe(
      '2027-01-01',
    );
    expect(callsTo('/accounts?userId=u1')).toBe(accountsBefore + 1);
    expect(callsTo('/transactions?userId=u1')).toBe(1);
  });

  it('offers only INCOME categories in the picker of the create modal (D7)', async () => {
    const wrapper = mountView();
    await flushPromises();

    await wrapper.get('[data-testid="recurring-income-new"]').trigger('click');
    await flushPromises();

    expect(
      document.body.querySelector(
        '[data-testid="recurring-income-category-cat-income"]',
      ),
    ).not.toBeNull();
    expect(
      document.body.querySelector(
        '[data-testid="recurring-income-category-cat-food"]',
      ),
    ).toBeNull();
    expect(
      document.body.querySelector(
        '[data-testid="recurring-income-category-none"]',
      )?.textContent,
    ).toContain('Sin categoría');
  });
});
