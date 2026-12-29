import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import UrgentRemindersBanner from './UrgentRemindersBanner.vue';
import type { SharedReminder } from '../../../core/services/SharedReminderService';

describe('UrgentRemindersBanner — shared reminders (AC41)', () => {
  it('renders the Spanish shared reminder titles through the existing in-app banner', () => {
    const sharedReminders: SharedReminder[] = [
      {
        key: 'inv',
        kind: 'INVITATION',
        title: 'Tienes invitaciones pendientes',
        body: '',
        urgency: 'DUE_TODAY',
      },
      {
        key: 'share',
        kind: 'SHARE_DUE',
        title: 'Tienes gastos compartidos por pagar',
        body: '',
        urgency: 'DUE_SOON',
      },
      {
        key: 'settlement',
        kind: 'SETTLEMENT_PENDING',
        title: 'Pagos por confirmar',
        body: '',
        urgency: 'DUE_TODAY',
      },
    ];

    const wrapper = mount(UrgentRemindersBanner, {
      props: { reminders: [], sharedReminders },
      global: {
        stubs: {
          UIcon: true,
          UButton: true,
          RouterLink: true,
        },
      },
    });

    const text = wrapper.text();
    expect(text).toContain('Tienes invitaciones pendientes');
    expect(text).toContain('Tienes gastos compartidos por pagar');
    expect(text).toContain('Pagos por confirmar');
  });

  it('keeps rendering subscription reminders unchanged', () => {
    const wrapper = mount(UrgentRemindersBanner, {
      props: {
        reminders: [
          {
            subscription: {
              id: 's1',
              userId: 'u1',
              accountId: 'acc-1',
              categoryId: null,
              name: 'Spotify',
              amount: 20,
              currency: 'USD',
              frequency: 'MONTHLY',
              nextDueDate: '2026-01-01',
              isActive: true,
              createdAt: '',
              updatedAt: '',
            },
            accountName: 'Cuenta',
            formattedAmount: '$20.00',
            formattedDueDate: '1 ene',
            daysRemaining: 0,
            urgency: 'DUE_TODAY',
            urgencyBadgeText: 'Vence hoy',
            isActionable: true,
          },
        ],
        sharedReminders: [],
      },
      global: {
        stubs: {
          UIcon: true,
          UButton: true,
          RouterLink: true,
        },
      },
    });

    expect(wrapper.text()).toContain('Spotify');
    expect(wrapper.text()).toContain('Vence hoy');
  });
});
