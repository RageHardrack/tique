import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import SharedExpensesSummaryTab from './SharedExpensesSummaryTab.vue';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type { CounterpartyBalance } from '../../../core/services/SharedBalanceService';
import type { SharedProjectionLine } from '../../../core/services/SharedExpenseProjectionService';

const projected: {
  lines: SharedProjectionLine[];
  estimatedTotalBase: number;
  realTotalBase: number;
} = {
  lines: [
    {
      templateId: 't-rent',
      dayKey: '2026-12-01',
      label: 'Alquiler',
      currency: 'USD',
      estimatedTotal: 300,
      myShare: 100,
      myShareBase: 375,
      confirmed: false,
    },
  ],
  estimatedTotalBase: 375,
  realTotalBase: 375,
};

const balances: CounterpartyBalance[] = [
  {
    householdId: 'h-1',
    counterpartyUserId: 'u2',
    counterpartyName: 'Mamá',
    currency: 'USD',
    theyOweYou: 10,
    youOweThem: 0,
    theyOweYouBase: 37.5,
    youOweThemBase: 0,
  },
];

describe('SharedExpensesSummaryTab — projection and balance mirror', () => {
  it('renders estimated/real totals from the projection and base-converted labels', () => {
    const wrapper = mount(SharedExpensesSummaryTab, {
      props: {
        members: [
          {
            id: 'u1',
            name: 'Daniel',
            email: 'daniel@example.com',
            role: 'OWNER',
          },
          { id: 'u2', name: 'Mamá', email: 'mama@example.com', role: 'MEMBER' },
        ],
        balances,
        templates: [],
        bills: [],
        projection: projected,
        baseCurrency: 'PEN',
        currentUserId: 'u1',
        convertFn: (amount: number, from: string, to: string) => {
          if (from === to) return amount;
          return amount * 3.75;
        },
      },
    });

    const text = wrapper.text();
    expect(text).toContain(CurrencyFormatter.format(375, 'PEN'));
    expect(text).toContain(
      `Mamá te debe ${CurrencyFormatter.format(37.5, 'PEN')}`,
    );
  });
});
