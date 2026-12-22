import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import { useTaxStore } from '../../store/tax.store';
import type { Account } from '../../../core/entities/Account';
import { useTransactionStore } from '../../store/transactions';
import type { Category } from '../../../core/entities/Category';
import { useExchangeRateStore } from '../../store/exchange-rates';
import CreateTransactionModal from './CreateTransactionModal.vue';
import type { Transaction } from '../../../core/entities/Transaction';
import { TaxApiClient } from '../../../infrastructure/api/TaxApiClient';

vi.mock('../../../infrastructure/api/TaxApiClient', () => ({
  TaxApiClient: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    getProjection: vi.fn(),
    getDeductibles: vi.fn(),
    getHistory: vi.fn(),
  },
}));

vi.mock('../../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn().mockResolvedValue([]),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const penAccount: Account = {
  id: 'acc-pen',
  userId: 'u1',
  name: 'BCP',
  type: 'CHECKING',
  balance: 1000,
  currency: 'PEN',
  createdAt: '',
  updatedAt: '',
};

const usdAccount: Account = {
  id: 'acc-usd',
  userId: 'u1',
  name: 'Zinli',
  type: 'WALLET',
  balance: 100,
  currency: 'USD',
  createdAt: '',
  updatedAt: '',
};

const categories: Category[] = [
  {
    id: 'cat-sunat',
    userId: 'u1',
    name: 'Pagos SUNAT',
    type: 'EXPENSE',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-sunat-child',
    userId: 'u1',
    name: 'Pago a cuenta 4ta',
    type: 'EXPENSE',
    parentId: 'cat-sunat',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-sunat-grandchild',
    userId: 'u1',
    name: 'Retención mensual',
    type: 'EXPENSE',
    parentId: 'cat-sunat-child',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-other',
    userId: 'u1',
    name: 'Mercado',
    type: 'EXPENSE',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-4ta',
    userId: 'u1',
    name: 'Honorarios',
    type: 'INCOME',
    taxCategory: 'FOURTH_CATEGORY_INCOME',
    createdAt: '',
    updatedAt: '',
  },
];

function byTestId(id: string) {
  return document.body.querySelector(
    `[data-testid="${id}"]`,
  ) as HTMLElement | null;
}

async function settle() {
  for (let i = 0; i < 4; i += 1) await nextTick();
  await flushPromises();
}

async function mountModal(
  accounts: Account[] = [penAccount],
  transaction: Transaction | null = null,
) {
  const wrapper = mount(CreateTransactionModal, {
    props: { open: true, accounts, categories, transaction },
    attachTo: document.body,
  });
  await settle();
  return wrapper;
}

function setupProfile(paymentCategoryId: string | null = 'cat-sunat') {
  const taxStore = useTaxStore();
  taxStore.profile = {
    taxProfileEnabled: true,
    taxCountry: 'PE',
    taxRuc: '15548932014',
    taxPaymentCategoryId: paymentCategoryId,
  };
}

describe('CreateTransactionModal.vue — withholding and SUNAT payment fields (criteria 41, 46)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.clearAllMocks();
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
    vi.mocked(TaxApiClient.getProfile).mockResolvedValue({
      taxProfileEnabled: true,
      taxCountry: 'PE',
      taxRuc: '15548932014',
      taxPaymentCategoryId: 'cat-sunat',
    });
    const rateStore = useExchangeRateStore();
    rateStore.rates = { USD: 1, PEN: 3.75, VES: 790 };
    setupProfile();
  });

  it('keeps the exact PEN withholding suggestion for 1000, 1500 and 2000', async () => {
    const wrapper = await mountModal([penAccount]);
    const vm = wrapper.vm as any;

    vm.form.type = 'INCOME';
    vm.form.accountId = 'acc-pen';
    await nextTick();

    for (const [amount, expected] of [
      [1000, 0],
      [1500, 0],
      [2000, 160],
    ] as const) {
      vm.form.amount = amount;
      vm.calculateWithholding();
      expect(vm.form.taxWithholdingAmount).toBe(expected);
    }
  });

  it('evaluates the withholding suggestion on the PEN-equivalent for USD accounts (D10)', async () => {
    const wrapper = await mountModal([penAccount, usdAccount]);
    const vm = wrapper.vm as any;

    vm.form.type = 'INCOME';
    vm.form.accountId = 'acc-usd';
    await nextTick();

    // 400 USD * 3.75 = 1500 PEN -> 0 (strict boundary).
    vm.form.amount = 400;
    vm.calculateWithholding();
    expect(vm.form.taxWithholdingAmount).toBe(0);

    // 500 USD * 3.75 = 1875 PEN -> 150.
    vm.form.amount = 500;
    vm.calculateWithholding();
    expect(vm.form.taxWithholdingAmount).toBe(150);

    // 1000 USD * 3.75 = 3750 PEN -> 300.
    vm.form.amount = 1000;
    vm.calculateWithholding();
    expect(vm.form.taxWithholdingAmount).toBe(300);
  });

  it('shows the SUNAT payment concept and period only for the payment category subtree', async () => {
    const wrapper = await mountModal([penAccount]);
    const vm = wrapper.vm as any;
    vm.form.type = 'EXPENSE';
    vm.form.accountId = 'acc-pen';
    await nextTick();

    for (const id of ['cat-sunat', 'cat-sunat-child', 'cat-sunat-grandchild']) {
      vm.form.categoryId = id;
      await settle();
      expect(document.body.textContent).toContain('Concepto de pago SUNAT');
      expect(document.body.textContent).toContain('Período');
    }

    const select = byTestId(
      'transaction-tax-payment-concept',
    ) as HTMLSelectElement;
    expect(
      Array.from(select.options).map((o) => o.textContent?.trim()),
    ).toEqual([
      'Sin clasificar',
      'Pago a cuenta 4ta',
      'Regularización anual 709',
      'Multa',
      'Otro',
    ]);

    vm.form.categoryId = 'cat-other';
    await settle();
    expect(document.body.textContent).not.toContain('Concepto de pago SUNAT');
    expect(byTestId('transaction-tax-payment-concept')).toBeNull();
    expect(byTestId('transaction-tax-payment-period')).toBeNull();
  });

  it('updates the period placeholder for each payment concept', async () => {
    const wrapper = await mountModal([penAccount]);
    const vm = wrapper.vm as any;
    vm.form.type = 'EXPENSE';
    vm.form.categoryId = 'cat-sunat';
    await settle();

    const period = () =>
      byTestId('transaction-tax-payment-period') as HTMLInputElement;

    vm.form.taxPaymentConcept = 'FOURTH_CATEGORY_ADVANCE';
    await nextTick();
    expect(period().getAttribute('placeholder')).toBe('YYYY-MM');

    vm.form.taxPaymentConcept = 'ANNUAL_REGULARIZATION';
    await nextTick();
    expect(period().getAttribute('placeholder')).toBe('YYYY');

    vm.form.taxPaymentConcept = 'FINE';
    await nextTick();
    expect(period().getAttribute('placeholder')).toBe('YYYY o YYYY-MM');

    vm.form.taxPaymentConcept = 'OTHER';
    await nextTick();
    expect(period().getAttribute('placeholder')).toBe('YYYY o YYYY-MM');
  });

  it('sends the concept and period when the category is in the payment subtree', async () => {
    const wrapper = await mountModal([penAccount]);
    const vm = wrapper.vm as any;
    const transactionStore = useTransactionStore();
    const createSpy = vi
      .spyOn(transactionStore, 'createTransaction')
      .mockResolvedValue({ id: 'tx-new' } as Transaction);

    vm.form.type = 'EXPENSE';
    vm.form.accountId = 'acc-pen';
    vm.form.categoryId = 'cat-sunat-grandchild';
    vm.form.amount = 250;
    vm.form.date = '2026-11-15';
    vm.form.taxPaymentConcept = 'FOURTH_CATEGORY_ADVANCE';
    vm.form.taxPaymentPeriod = '2026-11';
    await nextTick();

    await vm.handleSubmit();
    await settle();

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        categoryId: 'cat-sunat-grandchild',
        taxPaymentConcept: 'FOURTH_CATEGORY_ADVANCE',
        taxPaymentPeriod: '2026-11',
      }),
    );
    expect(wrapper.emitted('created')).toBeTruthy();
  });

  it('hides and does not send the concept and period outside the payment subtree', async () => {
    const wrapper = await mountModal([penAccount]);
    const vm = wrapper.vm as any;
    const transactionStore = useTransactionStore();
    const createSpy = vi
      .spyOn(transactionStore, 'createTransaction')
      .mockResolvedValue({ id: 'tx-new' } as Transaction);

    vm.form.type = 'EXPENSE';
    vm.form.accountId = 'acc-pen';
    vm.form.categoryId = 'cat-other';
    vm.form.amount = 250;
    vm.form.date = '2026-11-15';
    await nextTick();

    await vm.handleSubmit();
    await settle();

    const payload = createSpy.mock.calls[0]?.[0] as unknown as Record<
      string,
      unknown
    >;
    expect(payload).not.toHaveProperty('taxPaymentConcept');
    expect(payload).not.toHaveProperty('taxPaymentPeriod');
  });

  it('blocks an invalid period locally with the API copy and does not submit', async () => {
    const wrapper = await mountModal([penAccount]);
    const vm = wrapper.vm as any;
    const transactionStore = useTransactionStore();
    const createSpy = vi
      .spyOn(transactionStore, 'createTransaction')
      .mockResolvedValue({ id: 'tx-new' } as Transaction);

    vm.form.type = 'EXPENSE';
    vm.form.accountId = 'acc-pen';
    vm.form.categoryId = 'cat-sunat';
    vm.form.amount = 250;
    vm.form.date = '2026-11-15';
    vm.form.taxPaymentConcept = 'FOURTH_CATEGORY_ADVANCE';
    vm.form.taxPaymentPeriod = '2026';
    await nextTick();

    await vm.handleSubmit();
    await settle();

    expect(createSpy).not.toHaveBeenCalled();
    expect(byTestId('transaction-form-error')?.textContent).toContain(
      'taxPaymentPeriod must use the format YYYY-MM for FOURTH_CATEGORY_ADVANCE',
    );

    vm.form.taxPaymentConcept = '';
    vm.form.taxPaymentPeriod = '2026-11';
    await vm.handleSubmit();
    await settle();

    expect(createSpy).not.toHaveBeenCalled();
    expect(byTestId('transaction-form-error')?.textContent).toContain(
      'taxPaymentPeriod requires taxPaymentConcept',
    );

    vm.form.taxPaymentConcept = 'ANNUAL_REGULARIZATION';
    vm.form.taxPaymentPeriod = '2026-11';
    await vm.handleSubmit();
    await settle();

    expect(byTestId('transaction-form-error')?.textContent).toContain(
      'taxPaymentPeriod must use the format YYYY for ANNUAL_REGULARIZATION',
    );
  });

  it('shows the API 400 message in the modal error state and keeps it open', async () => {
    const wrapper = await mountModal([penAccount]);
    const vm = wrapper.vm as any;
    const transactionStore = useTransactionStore();
    const rejection = new Error(
      'taxPaymentPeriod must use the format YYYY for ANNUAL_REGULARIZATION',
    );
    const createSpy = vi
      .spyOn(transactionStore, 'createTransaction')
      .mockRejectedValueOnce(rejection);

    vm.form.type = 'EXPENSE';
    vm.form.accountId = 'acc-pen';
    vm.form.categoryId = 'cat-sunat';
    vm.form.amount = 250;
    vm.form.date = '2026-11-15';
    vm.form.taxPaymentConcept = 'ANNUAL_REGULARIZATION';
    vm.form.taxPaymentPeriod = '2026';
    await nextTick();

    await vm.handleSubmit();
    await settle();

    expect(createSpy).toHaveBeenCalled();
    expect(byTestId('transaction-form-error')?.textContent).toContain(
      rejection.message,
    );
    expect(wrapper.emitted('update:open')).toBeUndefined();
  });

  it('loads the stored concept and period when editing a transaction (D6)', async () => {
    const stored: Transaction = {
      id: 'tx-1',
      userId: 'u1',
      accountId: 'acc-pen',
      categoryId: 'cat-sunat',
      amount: 250,
      type: 'EXPENSE',
      date: '2026-11-15T12:00:00.000Z',
      taxPaymentConcept: 'FINE',
      taxPaymentPeriod: '2026',
      createdAt: '',
      updatedAt: '',
    };
    const wrapper = await mountModal([penAccount], stored);
    const vm = wrapper.vm as any;

    expect(vm.form.taxPaymentConcept).toBe('FINE');
    expect(vm.form.taxPaymentPeriod).toBe('2026');
    expect(
      (byTestId('transaction-tax-payment-concept') as HTMLSelectElement).value,
    ).toBe('FINE');
    expect(
      (byTestId('transaction-tax-payment-period') as HTMLInputElement).value,
    ).toBe('2026');
  });
});
