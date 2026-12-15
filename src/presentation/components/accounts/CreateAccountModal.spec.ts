import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

import CreateAccountModal from './CreateAccountModal.vue';
import type { Account, AccountType } from '../../../core/entities/Account';

interface AccountModalVm {
  form: {
    name: string;
    type: AccountType;
    balance: number;
    currency: string;
    paymentDueDay?: number | null;
  };
  errorMessage: string | null;
  handleSubmit: () => void;
}

function mountModal(account: Account | null = null) {
  const wrapper = mount(CreateAccountModal, {
    props: { open: true, account },
  });
  return { wrapper, vm: wrapper.vm as unknown as AccountModalVm };
}

const creditCard: Account = {
  id: 'acc-card',
  userId: 'u1',
  name: 'Visa',
  type: 'CREDIT_CARD',
  balance: 0,
  currency: 'USD',
  paymentDueDay: 10,
  createdAt: '',
  updatedAt: '',
};

describe('CreateAccountModal.vue - paymentDueDay (criterion 9)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('emits the due day typed for a credit card', () => {
    const { wrapper, vm } = mountModal();

    vm.form.name = 'Visa';
    vm.form.type = 'CREDIT_CARD';
    vm.form.balance = 0;
    vm.form.currency = 'USD';
    vm.form.paymentDueDay = 10;
    vm.handleSubmit();

    expect(wrapper.emitted('created')?.[0]?.[0]).toEqual(
      expect.objectContaining({
        name: 'Visa',
        type: 'CREDIT_CARD',
        paymentDueDay: 10,
      }),
    );
  });

  it('sends null when the due day is left empty, never guessing day 5', () => {
    const { wrapper, vm } = mountModal();

    vm.form.name = 'Visa';
    vm.form.type = 'CREDIT_CARD';
    vm.form.balance = 0;
    vm.form.currency = 'USD';
    vm.form.paymentDueDay = undefined;
    vm.handleSubmit();

    expect(wrapper.emitted('created')?.[0]?.[0]).toEqual(
      expect.objectContaining({ paymentDueDay: null }),
    );
  });

  it('rejects an out-of-range due day without emitting', () => {
    const { wrapper, vm } = mountModal();

    vm.form.name = 'Visa';
    vm.form.type = 'CREDIT_CARD';
    vm.form.balance = 0;
    vm.form.currency = 'USD';
    vm.form.paymentDueDay = 32;
    vm.handleSubmit();

    expect(wrapper.emitted('created')).toBeUndefined();
    expect(vm.errorMessage).toBe('El día de pago debe estar entre 1 y 31.');
  });

  it('reads a stored due day and returns it when editing', () => {
    const { wrapper, vm } = mountModal(creditCard);

    expect(vm.form.paymentDueDay).toBe(10);

    vm.form.name = 'Visa Gold';
    vm.handleSubmit();

    expect(wrapper.emitted('updated')?.[0]?.[0]).toBe('acc-card');
    expect(wrapper.emitted('updated')?.[0]?.[1]).toEqual(
      expect.objectContaining({ name: 'Visa Gold', paymentDueDay: 10 }),
    );
  });

  it('keeps a null stored due day empty instead of inventing day 5', () => {
    const { wrapper, vm } = mountModal({ ...creditCard, paymentDueDay: null });

    expect(vm.form.paymentDueDay ?? null).toBeNull();

    vm.handleSubmit();

    expect(wrapper.emitted('updated')?.[0]?.[1]).toEqual(
      expect.objectContaining({ paymentDueDay: null }),
    );
  });

  it('does not send a due day for a non-card account', () => {
    const { wrapper, vm } = mountModal();

    vm.form.name = 'Billetera';
    vm.form.type = 'WALLET';
    vm.form.balance = 100;
    vm.form.currency = 'USD';
    vm.form.paymentDueDay = 10;
    vm.handleSubmit();

    const payload = wrapper.emitted('created')?.[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(payload).toEqual({
      name: 'Billetera',
      type: 'WALLET',
      balance: 100,
      currency: 'USD',
    });
  });
});
