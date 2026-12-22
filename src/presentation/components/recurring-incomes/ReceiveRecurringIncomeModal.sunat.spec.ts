import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import type { Account } from '../../../core/entities/Account';
import { useExchangeRateStore } from '../../store/exchange-rates';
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
    applyTaxCategory: vi.fn(),
  },
}));

const penAccount: Account = {
  id: 'acc-pen',
  userId: 'u1',
  name: 'Cuenta Sueldo',
  type: 'CHECKING',
  balance: 100,
  currency: 'PEN',
  createdAt: '',
  updatedAt: '',
};

const usdAccount: Account = {
  id: 'acc-usd',
  userId: 'u1',
  name: 'Cuenta USD',
  type: 'CHECKING',
  balance: 100,
  currency: 'USD',
  createdAt: '',
  updatedAt: '',
};

function makeIncome(overrides: Partial<RecurringIncome> = {}): RecurringIncome {
  return {
    id: 'ri-4ta',
    userId: 'u1',
    accountId: 'acc-pen',
    categoryId: 'cat-4ta',
    name: 'Honorarios',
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
    ...overrides,
  };
}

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

function mountModal(row: RecurringIncome, accounts: Account[] = [penAccount]) {
  return mount(ReceiveRecurringIncomeModal, {
    props: { open: true, income: row, accounts },
    attachTo: document.body,
  });
}

function mountWithStoreHandler(row: RecurringIncome) {
  const store = useRecurringIncomeStore();
  return mount(ReceiveRecurringIncomeModal, {
    props: { open: true, income: row, accounts: [penAccount] },
    attrs: {
      onReceive: (payload: {
        id: string;
        receiptDate?: string;
        receivedAmount?: number;
        accountId?: string;
        note?: string;
        taxWithholdingAmount?: number;
        taxDocumentNumber?: string;
      }) =>
        store
          .receiveRecurringIncome(payload.id, {
            receiptDate: payload.receiptDate,
            receivedAmount: payload.receivedAmount,
            accountId: payload.accountId,
            note: payload.note,
            taxWithholdingAmount: payload.taxWithholdingAmount,
            taxDocumentNumber: payload.taxDocumentNumber,
          })
          .catch(() => undefined),
    },
    attachTo: document.body,
  });
}

function emittedPayload(wrapper: ReturnType<typeof mountModal>) {
  return wrapper.emitted('receive')?.[0]?.[0] as Record<string, unknown>;
}

describe('ReceiveRecurringIncomeModal.vue — 4ta withholding and RHE (criterion 44)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.clearAllMocks();
    const rateStore = useExchangeRateStore();
    rateStore.rates = { USD: 1, PEN: 3.75, VES: 790 };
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

  it('shows the 4ta withholding suggestion and RHE field with the exact copy', async () => {
    const wrapper = mountModal(makeIncome({ amount: 2000 }));
    await settle();

    expect(document.body.textContent).toContain('Retención 8% (PEN)');
    expect(document.body.textContent).toContain(
      'Sugerida automáticamente (8% si el monto en soles supera S/ 1,500).',
    );
    expect(document.body.textContent).toContain(
      'N° de Recibo por Honorarios (RHE)',
    );
    expect(
      (byTestId('receive-income-withholding') as HTMLInputElement).value,
    ).toBe('160');

    setInput('receive-income-withholding', '100');
    setInput('receive-income-rhe', 'E001-45');
    await settle();
    click(byTestId('receive-income-submit'));
    await settle();

    expect(emittedPayload(wrapper)).toEqual(
      expect.objectContaining({
        id: 'ri-4ta',
        taxWithholdingAmount: 100,
        taxDocumentNumber: 'E001-45',
      }),
    );
  });

  it('suggests 0 at the PEN 1500 boundary and allows editing it to 0', async () => {
    const wrapper = mountModal(makeIncome({ amount: 1500 }));
    await settle();

    expect(
      (byTestId('receive-income-withholding') as HTMLInputElement).value,
    ).toBe('0');

    click(byTestId('receive-income-submit'));
    await settle();

    expect(emittedPayload(wrapper)).toEqual(
      expect.objectContaining({ taxWithholdingAmount: 0 }),
    );
  });

  it('evaluates the suggestion on the PEN-equivalent of a USD receipt', async () => {
    const wrapper = mountModal(
      makeIncome({ amount: 500, currency: 'USD', accountId: 'acc-usd' }),
      [usdAccount],
    );
    await settle();

    // 500 USD * 3.75 = 1875 PEN -> 150.
    expect(
      (byTestId('receive-income-withholding') as HTMLInputElement).value,
    ).toBe('150');

    wrapper.unmount();
    document.body.innerHTML = '';
    const boundary = mountModal(
      makeIncome({
        id: 'ri-usd-boundary',
        amount: 400,
        currency: 'USD',
        accountId: 'acc-usd',
      }),
      [usdAccount],
    );
    await settle();

    // 400 USD * 3.75 = 1500 PEN, strict boundary -> 0.
    expect(
      (byTestId('receive-income-withholding') as HTMLInputElement).value,
    ).toBe('0');

    click(byTestId('receive-income-submit'));
    await settle();

    expect(emittedPayload(boundary)).toEqual(
      expect.objectContaining({ taxWithholdingAmount: 0 }),
    );
  });

  it('rejects a negative withholding locally without emitting', async () => {
    const wrapper = mountModal(makeIncome());
    await settle();

    setInput('receive-income-withholding', '-5');
    await settle();
    click(byTestId('receive-income-submit'));
    await settle();

    expect(byTestId('receive-income-errors')?.textContent).toContain(
      'La retención no puede ser negativa.',
    );
    expect(wrapper.emitted('receive')).toBeUndefined();
  });

  it('hides both fields and sends neither for 5ta and NONE income', async () => {
    for (const taxCategory of ['FIFTH_CATEGORY_INCOME', 'NONE'] as const) {
      document.body.innerHTML = '';
      const wrapper = mountModal(makeIncome({ taxCategory }));
      await settle();

      expect(document.body.textContent).not.toContain('Retención 8% (PEN)');
      expect(document.body.textContent).not.toContain(
        'N° de Recibo por Honorarios (RHE)',
      );

      click(byTestId('receive-income-submit'));
      await settle();

      const payload = emittedPayload(wrapper);
      expect(payload).not.toHaveProperty('taxWithholdingAmount');
      expect(payload).not.toHaveProperty('taxDocumentNumber');
      wrapper.unmount();
    }
  });

  it('shows the Guilliman 400 message in the modal error state', async () => {
    const rejection = new Error(
      'taxWithholdingAmount must be greater than or equal to 0',
    );
    vi.mocked(RecurringIncomeApiClient.receive).mockRejectedValueOnce(
      rejection,
    );

    mountWithStoreHandler(makeIncome());
    await settle();

    click(byTestId('receive-income-submit'));
    await settle();

    expect(byTestId('receive-income-errors')?.textContent).toContain(
      rejection.message,
    );
  });
});
