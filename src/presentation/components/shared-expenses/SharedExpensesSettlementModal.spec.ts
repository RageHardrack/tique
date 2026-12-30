import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import type { Account } from '../../../core/entities/Account';
import type { Category } from '../../../core/entities/Category';
import SharedExpensesSettlementModal from './SharedExpensesSettlementModal.vue';
import type {
  SharedBill,
  SharedBillShare,
  Settlement,
} from '../../../core/entities/SharedExpense';

const accounts: Account[] = [
  {
    id: 'acc-own',
    userId: 'u1',
    name: 'Mi cuenta',
    type: 'CHECKING',
    balance: 100,
    currency: 'USD',
    createdAt: '',
    updatedAt: '',
  },
];

const categories: Category[] = [
  {
    id: 'cat-expense',
    userId: 'u1',
    name: 'Casa',
    type: 'EXPENSE',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-income',
    userId: 'u1',
    name: 'Sueldo',
    type: 'INCOME',
    createdAt: '',
    updatedAt: '',
  },
];

const share: SharedBillShare = {
  id: 'sh-1',
  billId: 'b-1',
  userId: 'u2',
  amount: 100,
  amountSettled: 0,
  createdAt: '',
  updatedAt: '',
};

const bill: SharedBill = {
  id: 'b-1',
  householdId: 'h-1',
  templateId: null,
  createdById: 'u1',
  payerUserId: 'u1',
  name: 'Alquiler',
  amount: 200,
  currency: 'USD',
  splitMethod: 'EQUAL',
  periodKey: null,
  status: 'OPEN',
  createdAt: '',
  updatedAt: '',
  shares: [share],
  settlements: [],
};

const settlement: Settlement = {
  id: 'st-1',
  billId: 'b-1',
  shareId: 'sh-1',
  debtorUserId: 'u2',
  creditorUserId: 'u1',
  amount: 100,
  currency: 'USD',
  status: 'PENDING',
  markedByUserId: 'u2',
  markedAt: '',
  createdAt: '',
  updatedAt: '',
};

type SettlementModalProps = {
  open: boolean;
  mode: 'markPaid' | 'recordPayment' | 'confirm';
  bill: SharedBill | null;
  share?: SharedBillShare | null;
  settlement?: Settlement | null;
  remainingAmount?: number | null;
  currentUserId: string;
  accounts: Account[];
  categories: Category[];
  error?: string | null;
};

function mountModal(overrides: Partial<SettlementModalProps> = {}) {
  const props: SettlementModalProps = {
    open: true,
    mode: 'markPaid',
    bill,
    share,
    remainingAmount: 100,
    currentUserId: 'u2',
    accounts,
    categories,
    ...overrides,
  };
  return mount(SharedExpensesSettlementModal, {
    props,
    global: { stubs: { Teleport: true } },
  });
}

describe('SharedExpensesSettlementModal.vue', () => {
  it('renders Monto and Moneda, shows Tipo de cambio when currencies differ', async () => {
    const wrapper = mountModal();
    const text = wrapper.text();
    expect(text).toContain('Monto');
    expect(text).toContain('Moneda');
    expect(text).not.toContain('Tipo de cambio');

    const selects = wrapper.findAll('select');
    await selects[0].setValue('PEN');
    expect(wrapper.text()).toContain('Tipo de cambio');
  });

  it('blocks an amount above the remaining share with the local Spanish guard', async () => {
    const wrapper = mountModal();
    const input = wrapper.get('[data-testid="settlement-amount"]');
    await input.setValue('150');
    await wrapper.get('form').trigger('submit');

    expect(wrapper.text()).toContain(
      'El monto no puede superar lo que falta por pagar',
    );
    expect(wrapper.emitted('submit')).toBeUndefined();
  });

  it('shows Registrar en mis cuentas with the actor own pickers only for the payer own bill', async () => {
    const payerWrapper = mountModal({
      mode: 'confirm',
      settlement,
      share,
      remainingAmount: null,
      currentUserId: 'u1',
    });
    expect(payerWrapper.text()).toContain('Registrar en mis cuentas');

    const checkbox = payerWrapper.get('input[type="checkbox"]');
    await checkbox.setValue(true);
    const accountSelect = payerWrapper.get(
      '[data-testid="settlement-account"]',
    );
    const categorySelect = payerWrapper.get(
      '[data-testid="settlement-category"]',
    );
    expect(accountSelect.text()).toContain('Mi cuenta');
    expect(categorySelect.text()).toContain('Casa');
    expect(categorySelect.text()).not.toContain('Sueldo');

    await payerWrapper.get('form').trigger('submit');
    const payerPayload = payerWrapper.emitted('submit')?.[0]?.[0] as
      Record<string, unknown> | undefined;
    expect(payerPayload).toEqual({
      creditorAccountId: 'acc-own',
      payerCategoryId: 'cat-expense',
    });
    expect(payerPayload).not.toHaveProperty('debtorAccountId');
    expect(payerPayload).not.toHaveProperty('debtorCategoryId');

    const otherWrapper = mountModal({
      mode: 'confirm',
      settlement,
      share,
      remainingAmount: null,
      currentUserId: 'u3',
    });
    expect(otherWrapper.text()).not.toContain('Registrar en mis cuentas');
    await otherWrapper.get('form').trigger('submit');
    expect(otherWrapper.emitted('submit')?.[0]?.[0]).toEqual({});
  });
});
