import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import { useTaxStore } from '../../store/tax.store';
import { useConfirm } from '../../composables/useConfirm';
import type { Account } from '../../../core/entities/Account';
import RecurringIncomeModal from './RecurringIncomeModal.vue';
import { useTransactionStore } from '../../store/transactions';
import type { Category } from '../../../core/entities/Category';
import { ApiClient } from '../../../infrastructure/api/api-client';
import type { Transaction } from '../../../core/entities/Transaction';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';
import { RecurringIncomeApiClient } from '../../../infrastructure/api/RecurringIncomeApiClient';

vi.mock('../../../infrastructure/api/RecurringIncomeApiClient', () => ({
  RecurringIncomeApiClient: {
    getAll: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    receive: vi.fn(),
    remove: vi.fn(),
    applyTaxCategory: vi.fn(),
  },
}));

vi.mock('../../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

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
    id: 'cat-4ta',
    userId: 'u1',
    name: 'Honorarios',
    type: 'INCOME',
    taxCategory: 'FOURTH_CATEGORY_INCOME',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-5ta',
    userId: 'u1',
    name: 'Planilla',
    type: 'INCOME',
    taxCategory: 'FIFTH_CATEGORY_INCOME',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-other',
    userId: 'u1',
    name: 'Otros ingresos',
    type: 'INCOME',
    taxCategory: 'NONE',
    createdAt: '',
    updatedAt: '',
  },
];

const fourTaIncome: RecurringIncome = {
  id: 'ri-1',
  userId: 'u1',
  accountId: 'acc-1',
  categoryId: 'cat-4ta',
  name: 'Honorarios mensuales',
  amount: 2000,
  isEstimated: false,
  currency: 'PEN',
  frequency: 'MONTHLY',
  customIntervalDays: null,
  nextDueDate: '2026-12-01',
  isActive: true,
  taxCategory: 'FOURTH_CATEGORY_INCOME',
  createdAt: '',
  updatedAt: '',
};

function byTestId(id: string) {
  return document.body.querySelector(
    `[data-testid="${id}"]`,
  ) as HTMLElement | null;
}

function click(el: Element | null | undefined) {
  (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

function setInput(id: string, value: string) {
  const el = byTestId(id) as HTMLInputElement | null;
  if (!el) throw new Error(`missing input ${id}`);
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function setSelect(id: string, value: string) {
  const el = byTestId(id) as HTMLSelectElement | null;
  if (!el) throw new Error(`missing select ${id}`);
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function selectedOption(id: string): string {
  const el = byTestId(id) as HTMLSelectElement | null;
  if (!el) throw new Error(`missing select ${id}`);
  return el.value;
}

async function settle() {
  for (let i = 0; i < 4; i += 1) await nextTick();
}

function mountModal(income: RecurringIncome | null = null) {
  return mount(RecurringIncomeModal, {
    props: { open: true, income, accounts, categories, baseCurrency: 'PEN' },
    attachTo: document.body,
  });
}

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    userId: 'u1',
    accountId: 'acc-1',
    recurringIncomeId: 'ri-1',
    amount: 2000,
    type: 'INCOME',
    date: '2026-03-01T12:00:00.000Z',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

describe('RecurringIncomeModal.vue — SUNAT regime and apply (criteria 42, 43)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.clearAllMocks();
    vi.mocked(ApiClient.get).mockResolvedValue([] as never);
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
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the regime selector with the exact copy and prefills it from the category', async () => {
    mountModal();
    await settle();

    expect(document.body.textContent).toContain('Régimen SUNAT (opcional)');
    expect(document.body.textContent).toContain(
      'Se hereda de la categoría y puedes cambiarlo.',
    );

    const select = byTestId('recurring-income-regime') as HTMLSelectElement;
    expect(
      Array.from(select.options).map((o) => o.textContent?.trim()),
    ).toEqual(['Sin régimen', '4ta categoría', '5ta categoría']);
    // The first INCOME category is the 4ta category.
    expect(select.value).toBe('FOURTH_CATEGORY_INCOME');

    click(byTestId('recurring-income-category-cat-5ta'));
    await settle();
    expect(selectedOption('recurring-income-regime')).toBe(
      'FIFTH_CATEGORY_INCOME',
    );

    click(byTestId('recurring-income-category-cat-other'));
    await settle();
    expect(selectedOption('recurring-income-regime')).toBe('NONE');
  });

  it('lets the user override the inherited regime and sends taxCategory on create', async () => {
    const wrapper = mountModal();
    await settle();

    setInput('recurring-income-name', 'Freelance');
    setInput('recurring-income-amount', '2000');
    setInput('recurring-income-next-due-date', '2026-12-01');
    setSelect('recurring-income-regime', 'FIFTH_CATEGORY_INCOME');
    await settle();
    click(byTestId('recurring-income-submit'));
    await settle();

    expect(wrapper.emitted('create')?.[0]?.[0]).toEqual(
      expect.objectContaining({
        categoryId: 'cat-4ta',
        taxCategory: 'FIFTH_CATEGORY_INCOME',
      }),
    );
  });

  it('initializes the regime from the stored income on edit and sends it on update', async () => {
    const stored: RecurringIncome = {
      ...fourTaIncome,
      taxCategory: 'FIFTH_CATEGORY_INCOME',
    };
    const wrapper = mountModal(stored);
    await settle();

    expect(selectedOption('recurring-income-regime')).toBe(
      'FIFTH_CATEGORY_INCOME',
    );

    click(byTestId('recurring-income-submit'));
    await settle();

    expect(wrapper.emitted('update')?.[0]).toEqual([
      'ri-1',
      expect.objectContaining({ taxCategory: 'FIFTH_CATEGORY_INCOME' }),
    ]);
  });

  it('has no apply button in create mode', async () => {
    mountModal();
    await settle();

    expect(byTestId('recurring-income-apply-tax-category')).toBeNull();
  });

  it('confirms the apply with the linked count and Lima year, then applies and refreshes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T15:00:00.000Z'));

    const transactionStore = useTransactionStore();
    transactionStore.transactions = [
      makeTx({ id: 'tx-1', date: '2026-03-01T12:00:00.000Z' }),
      makeTx({ id: 'tx-2', date: '2026-08-01T12:00:00.000Z' }),
      makeTx({ id: 'tx-2025', date: '2025-08-01T12:00:00.000Z' }),
      makeTx({
        id: 'tx-other',
        date: '2026-08-01T12:00:00.000Z',
        recurringIncomeId: 'ri-2',
      }),
    ];
    const fetchTransactionsSpy = vi
      .spyOn(transactionStore, 'fetchTransactions')
      .mockResolvedValue();
    const taxStore = useTaxStore();
    const fetchProjectionSpy = vi
      .spyOn(taxStore, 'fetchProjection')
      .mockResolvedValue();
    vi.mocked(RecurringIncomeApiClient.applyTaxCategory).mockResolvedValueOnce({
      updated: 2,
    });

    mountModal(fourTaIncome);
    await settle();

    click(byTestId('recurring-income-apply-tax-category'));
    await flushPromises();

    const { state } = useConfirm();
    expect(state.isOpen).toBe(true);
    expect(state.message).toBe(
      'Se actualizará el régimen de 2 cobros del año 2026 a «4ta categoría». ¿Continuar?',
    );
    expect(RecurringIncomeApiClient.applyTaxCategory).not.toHaveBeenCalled();

    state.onConfirm();
    await flushPromises();
    await settle();

    expect(RecurringIncomeApiClient.applyTaxCategory).toHaveBeenCalledWith(
      'ri-1',
      'token-1',
    );
    expect(fetchTransactionsSpy).toHaveBeenCalledWith('u1');
    expect(fetchProjectionSpy).toHaveBeenCalledWith('u1');
    expect(byTestId('recurring-income-apply-message')?.textContent).toContain(
      'Se actualizaron 2 cobros de 2026',
    );
  });

  it('loads the linked transactions when the apply action starts on a direct visit', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T15:00:00.000Z'));

    const transactionStore = useTransactionStore();
    transactionStore.transactions = [];
    vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/transactions?userId=u1') {
        return [
          makeTx({ id: 'tx-1', date: '2026-03-01T12:00:00.000Z' }),
          makeTx({ id: 'tx-2', date: '2026-08-01T12:00:00.000Z' }),
          makeTx({ id: 'tx-2025', date: '2025-08-01T12:00:00.000Z' }),
        ] as never;
      }
      return [] as never;
    });

    mountModal(fourTaIncome);
    await settle();

    click(byTestId('recurring-income-apply-tax-category'));
    await flushPromises();

    expect(ApiClient.get).toHaveBeenCalledWith('/transactions?userId=u1');
    const { state } = useConfirm();
    expect(state.isOpen).toBe(true);
    expect(state.message).toBe(
      'Se actualizará el régimen de 2 cobros del año 2026 a «4ta categoría». ¿Continuar?',
    );
    state.onCancel();
  });

  it('does nothing when the apply confirmation is cancelled', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T15:00:00.000Z'));

    const transactionStore = useTransactionStore();
    transactionStore.transactions = [
      makeTx({ id: 'tx-1', date: '2026-03-01T12:00:00.000Z' }),
    ];

    mountModal(fourTaIncome);
    await settle();

    click(byTestId('recurring-income-apply-tax-category'));
    await flushPromises();

    const { state } = useConfirm();
    expect(state.isOpen).toBe(true);
    state.onCancel();
    await flushPromises();

    expect(RecurringIncomeApiClient.applyTaxCategory).not.toHaveBeenCalled();
  });

  it('shows the zero-result copy when no receipt is updated', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T15:00:00.000Z'));

    const transactionStore = useTransactionStore();
    transactionStore.transactions = [];
    vi.spyOn(transactionStore, 'fetchTransactions').mockResolvedValue();
    const taxStore = useTaxStore();
    vi.spyOn(taxStore, 'fetchProjection').mockResolvedValue();
    vi.mocked(RecurringIncomeApiClient.applyTaxCategory).mockResolvedValueOnce({
      updated: 0,
    });

    mountModal(fourTaIncome);
    await settle();

    click(byTestId('recurring-income-apply-tax-category'));
    await flushPromises();
    useConfirm().state.onConfirm();
    await flushPromises();
    await settle();

    expect(byTestId('recurring-income-apply-message')?.textContent).toContain(
      'No se actualizó ningún cobro',
    );
  });

  it('shows the API error message in the modal error state when applying fails', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T15:00:00.000Z'));

    const transactionStore = useTransactionStore();
    transactionStore.transactions = [];
    vi.mocked(RecurringIncomeApiClient.applyTaxCategory).mockRejectedValueOnce(
      new Error('Recurring income not found'),
    );

    mountModal(fourTaIncome);
    await settle();

    click(byTestId('recurring-income-apply-tax-category'));
    await flushPromises();
    useConfirm().state.onConfirm();
    await flushPromises();
    await settle();

    expect(byTestId('recurring-income-errors')?.textContent).toContain(
      'Recurring income not found',
    );
  });
});
