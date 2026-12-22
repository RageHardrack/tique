import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import type { Account } from '../../../core/entities/Account';
import RecurringIncomeModal from './RecurringIncomeModal.vue';
import type { Category } from '../../../core/entities/Category';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';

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
];

const stored: RecurringIncome = {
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

const BASE_CREATE_KEYS = [
  'accountId',
  'amount',
  'categoryId',
  'currency',
  'customIntervalDays',
  'frequency',
  'isEstimated',
  'name',
  'nextDueDate',
];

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

function mountModal(income: RecurringIncome | null = null) {
  return mount(RecurringIncomeModal, {
    props: { open: true, income, accounts, categories, baseCurrency: 'PEN' },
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

describe('RecurringIncomeModal.vue — S7 SUNAT profile gating', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.clearAllMocks();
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
    'hides regime and apply UI for a $label and sends the base create payload keys',
    async ({ profile }) => {
      setupUser(profile);
      const wrapper = mountModal();
      await settle();

      expect(document.body.textContent).not.toContain(
        'Régimen SUNAT (opcional)',
      );
      expect(byTestId('recurring-income-regime')).toBeNull();

      setInput('recurring-income-name', 'Freelance');
      setInput('recurring-income-amount', '2000');
      setInput('recurring-income-next-due-date', '2026-12-01');
      await settle();
      click(byTestId('recurring-income-submit'));
      await settle();

      const payload = wrapper.emitted('create')?.[0]?.[0];
      if (!payload) throw new Error('expected create payload');
      expect(Object.keys(payload).sort()).toEqual(BASE_CREATE_KEYS);
      expect(payload).not.toHaveProperty('taxCategory');
    },
  );

  it.each(inactiveProfiles)(
    'hides the apply action and omits taxCategory on edit for a $label',
    async ({ profile }) => {
      setupUser(profile);
      const wrapper = mountModal(stored);
      await settle();

      expect(byTestId('recurring-income-regime')).toBeNull();
      expect(byTestId('recurring-income-apply-tax-category')).toBeNull();

      click(byTestId('recurring-income-submit'));
      await settle();

      const emitted = wrapper.emitted('update')?.[0];
      expect(emitted?.[0]).toBe('ri-1');
      const payload = emitted?.[1];
      if (!payload) throw new Error('expected update payload');
      expect(Object.keys(payload).sort()).toEqual(BASE_CREATE_KEYS);
      expect(payload).not.toHaveProperty('taxCategory');
    },
  );

  it('shows the regime and apply UI and sends taxCategory for an active PE profile', async () => {
    setupUser({ taxProfileEnabled: true, taxCountry: 'PE' });
    const wrapper = mountModal(stored);
    await settle();

    expect(document.body.textContent).toContain('Régimen SUNAT (opcional)');
    expect(byTestId('recurring-income-regime')).not.toBeNull();
    expect(byTestId('recurring-income-apply-tax-category')).not.toBeNull();

    click(byTestId('recurring-income-submit'));
    await settle();

    const payload = wrapper.emitted('update')?.[0]?.[1];
    expect(payload).toHaveProperty('taxCategory', 'FOURTH_CATEGORY_INCOME');
  });
});
