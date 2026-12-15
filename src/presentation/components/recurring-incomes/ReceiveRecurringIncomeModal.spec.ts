import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import type { Account } from '../../../core/entities/Account';
import { useExchangeRateStore } from '../../store/exchange-rates';
import { DateFormatter } from '../../../core/services/DateFormatter';
import { useRecurringIncomeStore } from '../../store/recurring-incomes';
import ReceiveRecurringIncomeModal from './ReceiveRecurringIncomeModal.vue';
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
  {
    id: 'acc-2',
    userId: 'u1',
    name: 'Ahorros',
    type: 'SAVINGS',
    balance: 500,
    currency: 'PEN',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'acc-usd',
    userId: 'u1',
    name: 'Cuenta USD',
    type: 'CHECKING',
    balance: 100,
    currency: 'USD',
    createdAt: '',
    updatedAt: '',
  },
];

const usdIncome: RecurringIncome = {
  id: 'ri-usd',
  userId: 'u1',
  accountId: 'acc-1',
  categoryId: 'cat-income',
  name: 'Freelance',
  amount: 3000,
  isEstimated: false,
  currency: 'USD',
  frequency: 'MONTHLY',
  customIntervalDays: null,
  nextDueDate: '2026-12-01',
  isActive: true,
  createdAt: '',
  updatedAt: '',
};

const income: RecurringIncome = {
  id: 'ri-1',
  userId: 'u1',
  accountId: 'acc-1',
  categoryId: 'cat-income',
  name: 'Sueldo',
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

async function settle() {
  for (let i = 0; i < 4; i += 1) await nextTick();
}

function mountModal(row: RecurringIncome | null = income) {
  return mount(ReceiveRecurringIncomeModal, {
    props: { open: true, income: row, accounts },
    attachTo: document.body,
  });
}

/** Mimics the view: the modal emits and the store performs the receipt. */
function mountWithStoreHandler(row: RecurringIncome) {
  const store = useRecurringIncomeStore();
  return mount(ReceiveRecurringIncomeModal, {
    props: { open: true, income: row, accounts },
    attrs: {
      onReceive: (payload: {
        id: string;
        receiptDate?: string;
        receivedAmount?: number;
        accountId?: string;
        note?: string;
      }) =>
        store
          .receiveRecurringIncome(payload.id, {
            receiptDate: payload.receiptDate,
            receivedAmount: payload.receivedAmount,
            accountId: payload.accountId,
            note: payload.note,
          })
          .catch(() => undefined),
    },
    attachTo: document.body,
  });
}

describe('ReceiveRecurringIncomeModal.vue', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.clearAllMocks();
    const rateStore = useExchangeRateStore();
    rateStore.rates = { USD: 1, PEN: 3.5, VES: 790 };
    const auth = useAuthStore();
    auth.accessToken = 'token-1';
  });

  it('confirms the receipt with the row defaults', async () => {
    const wrapper = mountModal();
    await settle();

    expect(document.body.textContent).toContain('Registrar cobro');
    expect(document.body.textContent).toContain('Sueldo');
    expect((byTestId('receive-income-amount') as HTMLInputElement).value).toBe(
      '1000',
    );
    expect((byTestId('receive-income-note') as HTMLInputElement).value).toBe(
      'Cobro recurrente: Sueldo',
    );
    expect((byTestId('receive-income-date') as HTMLInputElement).value).toBe(
      DateFormatter.toInputDate(),
    );

    click(byTestId('receive-income-submit'));
    await settle();

    const payload = wrapper.emitted('receive')?.[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(payload).toEqual(
      expect.objectContaining({
        id: 'ri-1',
        receivedAmount: 1000,
        accountId: 'acc-1',
        note: 'Cobro recurrente: Sueldo',
      }),
    );
    expect(payload.receiptDate).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(String(payload.receiptDate).slice(0, 10)).toBe(
      DateFormatter.toInputDate(),
    );
  });

  it('sends the overridden account, amount and date', async () => {
    const wrapper = mountModal();
    await settle();

    click(byTestId('receive-income-account-acc-2'));
    setInput('receive-income-amount', '950');
    setInput('receive-income-date', '2026-12-03');
    await settle();
    click(byTestId('receive-income-submit'));
    await settle();

    expect(wrapper.emitted('receive')?.[0]?.[0]).toEqual(
      expect.objectContaining({
        id: 'ri-1',
        accountId: 'acc-2',
        receivedAmount: 950,
      }),
    );
    expect(
      (wrapper.emitted('receive')![0][0] as { receiptDate: string })
        .receiptDate,
    ).toBe(DateFormatter.toIsoString('2026-12-03'));
  });

  it('rejects a non-positive received amount without emitting', async () => {
    const wrapper = mountModal();
    await settle();

    setInput('receive-income-amount', '0');
    await settle();
    click(byTestId('receive-income-submit'));
    await settle();

    expect(byTestId('receive-income-errors')?.textContent).toContain(
      'El monto recibido debe ser mayor a 0.',
    );
    expect(wrapper.emitted('receive')).toBeUndefined();
  });

  it('prefills the received amount converted to the account currency and labels it in that currency', async () => {
    const wrapper = mountModal(usdIncome);
    await settle();

    // 3000 USD * 3.5 = 10500 PEN, editable estimate
    expect((byTestId('receive-income-amount') as HTMLInputElement).value).toBe(
      '10500',
    );
    expect(byTestId('receive-income-amount-label')?.textContent).toContain(
      'PEN',
    );
    expect(byTestId('receive-income-amount-label')?.textContent).not.toContain(
      'USD',
    );

    click(byTestId('receive-income-submit'));
    await settle();

    expect(wrapper.emitted('receive')?.[0]?.[0]).toEqual(
      expect.objectContaining({
        id: 'ri-usd',
        accountId: 'acc-1',
        receivedAmount: 10500,
      }),
    );
  });

  it('re-suggests the amount in the new account currency when another account is picked', async () => {
    const wrapper = mountModal(usdIncome);
    await settle();

    click(byTestId('receive-income-account-acc-usd'));
    await settle();

    expect((byTestId('receive-income-amount') as HTMLInputElement).value).toBe(
      '3000',
    );
    expect(byTestId('receive-income-amount-label')?.textContent).toContain(
      'USD',
    );

    setInput('receive-income-amount', '2900');
    await settle();
    click(byTestId('receive-income-submit'));
    await settle();

    expect(wrapper.emitted('receive')?.[0]?.[0]).toEqual(
      expect.objectContaining({ accountId: 'acc-usd', receivedAmount: 2900 }),
    );
  });

  it('blocks a cross-currency receipt with an empty amount using the account-currency copy', async () => {
    const wrapper = mountModal(usdIncome);
    await settle();

    setInput('receive-income-amount', '');
    await settle();
    click(byTestId('receive-income-submit'));
    await settle();

    expect(byTestId('receive-income-errors')?.textContent).toContain(
      'Ingresa el monto recibido en PEN',
    );
    expect(wrapper.emitted('receive')).toBeUndefined();
  });

  it('shows the Guilliman 400 message in the modal error state and stays open', async () => {
    const rejection = new Error(
      'receivedAmount is required when the account currency differs from the income currency',
    );
    vi.mocked(RecurringIncomeApiClient.receive).mockRejectedValueOnce(
      rejection,
    );

    const wrapper = mountWithStoreHandler(usdIncome);
    await settle();

    click(byTestId('receive-income-submit'));
    await settle();

    expect(byTestId('receive-income-errors')?.textContent).toContain(
      rejection.message,
    );
    expect(wrapper.emitted('update:open')).toBeUndefined();
  });

  it('closes the modal once the store confirms the receipt', async () => {
    vi.mocked(RecurringIncomeApiClient.receive).mockResolvedValueOnce({
      transactionId: 'tx-1',
      recurringIncome: { ...usdIncome, nextDueDate: '2027-01-01' },
    });

    const wrapper = mountWithStoreHandler(usdIncome);
    await settle();

    click(byTestId('receive-income-submit'));
    await settle();

    expect(wrapper.emitted('update:open')?.[0]).toEqual([false]);
    expect(byTestId('receive-income-errors')).toBeNull();
  });
});
