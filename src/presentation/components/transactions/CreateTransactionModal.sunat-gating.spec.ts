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
    id: 'cat-4ta',
    userId: 'u1',
    name: 'Honorarios',
    type: 'INCOME',
    taxCategory: 'FOURTH_CATEGORY_INCOME',
    createdAt: '',
    updatedAt: '',
  },
];

interface CreateTransactionModalVm {
  form: {
    type: 'EXPENSE' | 'INCOME' | 'TRANSFER';
    accountId: string;
    categoryId: string;
    amount: number | null;
    date: string;
    taxPaymentConcept: string;
    taxPaymentPeriod: string;
    taxWithholdingAmount: number | null;
  };
  calculateWithholding: () => void;
  handleSubmit: () => Promise<void>;
}

const BASE_TRANSACTION_KEYS = [
  'accountId',
  'amount',
  'categoryId',
  'date',
  'destinationAccountId',
  'destinationAmount',
  'exchangeRate',
  'note',
  'taxCategory',
  'taxDeductionType',
  'taxDocumentNumber',
  'taxDocumentType',
  'taxWithholdingAmount',
  'type',
  'userId',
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

async function mountModal(accounts: Account[] = [penAccount, usdAccount]) {
  const wrapper = mount(CreateTransactionModal, {
    props: { open: true, accounts, categories },
    attachTo: document.body,
  });
  await settle();
  return wrapper;
}

function setupProfile(profile: {
  taxProfileEnabled?: boolean;
  taxCountry?: string;
}) {
  const auth = useAuthStore();
  auth.accessToken = 'token-1';
  auth.user = {
    id: 'u1',
    email: 'd@l.local',
    name: 'Daniel',
    role: 'USER',
    timezone: 'UTC',
    createdAt: '',
    ...profile,
  };
  const taxStore = useTaxStore();
  taxStore.profile = {
    taxProfileEnabled: profile.taxProfileEnabled ?? false,
    taxCountry: profile.taxCountry ?? 'PE',
    taxRuc: null,
    taxPaymentCategoryId: 'cat-sunat',
  };
  vi.mocked(TaxApiClient.getProfile).mockResolvedValue({
    taxProfileEnabled: profile.taxProfileEnabled ?? false,
    taxCountry: profile.taxCountry ?? 'PE',
    taxRuc: null,
    taxPaymentCategoryId: 'cat-sunat',
  });
}

describe('CreateTransactionModal.vue — S7 SUNAT profile gating', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.clearAllMocks();
    const rateStore = useExchangeRateStore();
    rateStore.rates = { USD: 1, PEN: 3.75, VES: 790 };
  });

  const inactiveProfiles: {
    label: string;
    profile: { taxProfileEnabled: boolean; taxCountry: string };
  }[] = [
    {
      label: 'disabled profile in Peru',
      profile: { taxProfileEnabled: false, taxCountry: 'PE' },
    },
    {
      label: 'enabled profile outside Peru',
      profile: { taxProfileEnabled: true, taxCountry: 'VE' },
    },
  ];

  it.each(inactiveProfiles)(
    'hides the payment fields, skips the profile call and sends the base payload keys for a $label',
    async ({ profile }) => {
      setupProfile(profile);
      const wrapper = await mountModal();
      const vm = wrapper.vm as unknown as CreateTransactionModalVm;
      const transactionStore = useTransactionStore();
      const createSpy = vi
        .spyOn(transactionStore, 'createTransaction')
        .mockResolvedValue({ id: 'tx-new' } as Transaction);

      expect(TaxApiClient.getProfile).not.toHaveBeenCalled();

      vm.form.type = 'EXPENSE';
      vm.form.accountId = 'acc-pen';
      vm.form.categoryId = 'cat-sunat-child';
      vm.form.amount = 250;
      vm.form.date = '2026-11-15';
      await nextTick();

      expect(document.body.textContent).not.toContain('Concepto de pago SUNAT');
      expect(byTestId('transaction-tax-payment-fields')).toBeNull();

      await vm.handleSubmit();
      await settle();

      const payload = createSpy.mock.calls[0]?.[0] as unknown as Record<
        string,
        unknown
      >;
      expect(Object.keys(payload).sort()).toEqual(BASE_TRANSACTION_KEYS);
      expect(payload).not.toHaveProperty('taxPaymentConcept');
      expect(payload).not.toHaveProperty('taxPaymentPeriod');
    },
  );

  it.each(inactiveProfiles)(
    'keeps the pre-gating raw PEN-less withholding suggestion for a $label',
    async ({ profile }) => {
      setupProfile(profile);
      const wrapper = await mountModal();
      const vm = wrapper.vm as unknown as CreateTransactionModalVm;

      vm.form.type = 'INCOME';
      vm.form.accountId = 'acc-usd';
      vm.form.amount = 500;
      await nextTick();
      vm.calculateWithholding();

      // Base behavior compared the raw account-currency amount to 1500.
      expect(vm.form.taxWithholdingAmount).toBe(0);
    },
  );

  it('shows the payment fields and sends concept and period for an active PE profile', async () => {
    setupProfile({ taxProfileEnabled: true, taxCountry: 'PE' });
    const wrapper = await mountModal();
    const vm = wrapper.vm as unknown as CreateTransactionModalVm;
    const transactionStore = useTransactionStore();
    const createSpy = vi
      .spyOn(transactionStore, 'createTransaction')
      .mockResolvedValue({ id: 'tx-new' } as Transaction);

    vm.form.type = 'EXPENSE';
    vm.form.accountId = 'acc-pen';
    vm.form.categoryId = 'cat-sunat-child';
    vm.form.amount = 250;
    vm.form.date = '2026-11-15';
    vm.form.taxPaymentConcept = 'FOURTH_CATEGORY_ADVANCE';
    vm.form.taxPaymentPeriod = '2026-11';
    await nextTick();

    expect(byTestId('transaction-tax-payment-fields')).not.toBeNull();
    expect(document.body.textContent).toContain('Concepto de pago SUNAT');

    await vm.handleSubmit();
    await settle();

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        taxPaymentConcept: 'FOURTH_CATEGORY_ADVANCE',
        taxPaymentPeriod: '2026-11',
      }),
    );
  });

  it('applies the PEN-equivalent withholding rule for an active PE profile', async () => {
    setupProfile({ taxProfileEnabled: true, taxCountry: 'PE' });
    const wrapper = await mountModal();
    const vm = wrapper.vm as unknown as CreateTransactionModalVm;

    vm.form.type = 'INCOME';
    vm.form.accountId = 'acc-usd';
    vm.form.amount = 500;
    await nextTick();
    vm.calculateWithholding();

    // 500 USD * 3.75 = 1875 PEN -> 150.
    expect(vm.form.taxWithholdingAmount).toBe(150);
  });
});
