import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import type { Account } from '../../../core/entities/Account';
import { useExchangeRateStore } from '../../store/exchange-rates';
import ReceiveRecurringIncomeModal from './ReceiveRecurringIncomeModal.vue';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';

const account: Account = {
  id: 'acc-pen',
  userId: 'u1',
  name: 'Cuenta Sueldo',
  type: 'CHECKING',
  balance: 100,
  currency: 'PEN',
  createdAt: '',
  updatedAt: '',
};

const fourTaIncome: RecurringIncome = {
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
};

const BASE_PAYLOAD_KEYS = [
  'accountId',
  'id',
  'note',
  'receiptDate',
  'receivedAmount',
];

function byTestId(id: string) {
  return document.body.querySelector(
    `[data-testid="${id}"]`,
  ) as HTMLElement | null;
}

function click(el: Element | null | undefined) {
  (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

async function settle() {
  for (let i = 0; i < 4; i += 1) await nextTick();
}

function mountModal(row: RecurringIncome) {
  return mount(ReceiveRecurringIncomeModal, {
    props: { open: true, income: row, accounts: [account] },
    attachTo: document.body,
  });
}

function setupUser(profile: {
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
}

describe('ReceiveRecurringIncomeModal.vue — S7 SUNAT profile gating', () => {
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
    'hides withholding and RHE and sends the base payload keys for a $label',
    async ({ profile }) => {
      setupUser(profile);
      const wrapper = mountModal(fourTaIncome);
      await settle();

      expect(document.body.textContent).not.toContain('Retención 8% (PEN)');
      expect(document.body.textContent).not.toContain(
        'N° de Recibo por Honorarios (RHE)',
      );
      expect(byTestId('receive-income-withholding')).toBeNull();
      expect(byTestId('receive-income-rhe')).toBeNull();

      click(byTestId('receive-income-submit'));
      await settle();

      const payload = wrapper.emitted('receive')?.[0]?.[0] as Record<
        string,
        unknown
      >;
      expect(Object.keys(payload).sort()).toEqual(BASE_PAYLOAD_KEYS);
      expect(payload).not.toHaveProperty('taxWithholdingAmount');
      expect(payload).not.toHaveProperty('taxDocumentNumber');
    },
  );

  it('shows withholding and RHE and sends them for an active PE profile', async () => {
    setupUser({ taxProfileEnabled: true, taxCountry: 'PE' });
    const wrapper = mountModal(fourTaIncome);
    await settle();

    expect(document.body.textContent).toContain('Retención 8% (PEN)');
    expect(document.body.textContent).toContain(
      'N° de Recibo por Honorarios (RHE)',
    );

    click(byTestId('receive-income-submit'));
    await settle();

    const payload = wrapper.emitted('receive')?.[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(payload).toHaveProperty('taxWithholdingAmount', 160);
  });
});
