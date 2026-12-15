import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import AccountCard from './AccountCard.vue';
import type { Account } from '../../../core/entities/Account';

function makeCard(overrides: Partial<Account> = {}): Account {
  return {
    id: 'acc-card',
    userId: 'u1',
    name: 'Visa',
    type: 'CREDIT_CARD',
    balance: 100,
    currency: 'USD',
    creditLimit: 1000,
    monthlyInterestRate: 4.5,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

describe('AccountCard.vue - payment due day (criterion 9)', () => {
  it('renders the stored due day', () => {
    const wrapper = mount(AccountCard, {
      props: { account: makeCard({ paymentDueDay: 10 }) },
    });

    expect(wrapper.text()).toContain('Pago: día 10');
  });

  it('renders Día de pago no configurado instead of guessing day 5', () => {
    const wrapper = mount(AccountCard, {
      props: { account: makeCard({ paymentDueDay: null }) },
    });

    expect(wrapper.text()).toContain('Día de pago no configurado');
    expect(wrapper.text()).not.toContain('día 5');
  });
});
