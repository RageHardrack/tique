import { describe, expect, it, vi } from 'vitest';

import { SharedReminderService } from './SharedReminderService';
import type {
  HouseholdInvitation,
  SharedBill,
  Settlement,
} from '../entities/SharedExpense';

const invitation: HouseholdInvitation = {
  id: 'inv-1',
  householdName: 'Familia',
  createdAt: '2026-01-03',
};

function bill(overrides: Partial<SharedBill> = {}): SharedBill {
  return {
    id: 'b-1',
    householdId: 'h-1',
    createdById: 'u1',
    payerUserId: 'u1',
    name: 'Alquiler',
    amount: 100,
    currency: 'USD',
    splitMethod: 'EQUAL',
    periodKey: '2026-01',
    status: 'OPEN',
    createdAt: '',
    updatedAt: '',
    shares: [
      {
        id: 'sh-1',
        billId: 'b-1',
        userId: 'u2',
        amount: 50,
        amountSettled: 0,
        createdAt: '',
        updatedAt: '',
      },
    ],
    settlements: [],
    ...overrides,
  };
}

function settlement(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: 's-1',
    billId: 'b-1',
    shareId: 'sh-1',
    debtorUserId: 'u2',
    creditorUserId: 'u1',
    amount: 20,
    currency: 'USD',
    status: 'PENDING',
    markedByUserId: 'u2',
    markedAt: '',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

describe('SharedReminderService (D12, AC41)', () => {
  it('returns no reminders when nothing is pending', () => {
    expect(
      SharedReminderService.build({
        receivedInvitations: [],
        bills: [],
        settlements: [],
        templates: [],
        userId: 'u1',
        currentDate: new Date('2026-01-10T12:00:00.000Z'),
        timezone: 'UTC',
      }),
    ).toEqual([]);
  });

  it('raises Tienes invitaciones pendientes when GET /invitations/me is non-empty', () => {
    const reminders = SharedReminderService.build({
      receivedInvitations: [invitation],
      bills: [],
      settlements: [],
      templates: [],
      userId: 'u1',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
    });
    expect(reminders).toHaveLength(1);
    expect(reminders[0].kind).toBe('INVITATION');
    expect(reminders[0].title).toBe('Tienes invitaciones pendientes');
  });

  it('raises Tienes gastos compartidos por pagar for an OPEN/PARTIAL bill whose period is due in the window', () => {
    const current = SharedReminderService.build({
      receivedInvitations: [],
      bills: [bill()],
      settlements: [],
      templates: [],
      userId: 'u2',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
    });
    expect(current).toHaveLength(1);
    expect(current[0].kind).toBe('SHARE_DUE');
    expect(current[0].title).toBe('Tienes gastos compartidos por pagar');

    const future = SharedReminderService.build({
      receivedInvitations: [],
      bills: [bill({ periodKey: '2026-02' })],
      settlements: [],
      templates: [],
      userId: 'u2',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
    });
    expect(future).toEqual([]);
  });

  it('uses a template nextDueDate inside the reminder window and skips settled or VOID bills', () => {
    const template = {
      id: 't-1',
      householdId: 'h-1',
      createdById: 'u1',
      name: 'Alquiler',
      estimatedAmount: 100,
      currency: 'USD',
      frequency: 'MONTHLY' as const,
      customIntervalDays: null,
      nextDueDate: '2026-01-12',
      isActive: true,
      splitMethod: 'EQUAL' as const,
      payerUserId: 'u1',
      createdAt: '',
      updatedAt: '',
      participants: [],
    };

    const due = SharedReminderService.build({
      receivedInvitations: [],
      bills: [bill({ templateId: 't-1', periodKey: null })],
      settlements: [],
      templates: [template],
      userId: 'u2',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
      thresholdDays: 3,
    });
    expect(due).toHaveLength(1);

    const paid = SharedReminderService.build({
      receivedInvitations: [],
      bills: [
        bill({
          templateId: 't-1',
          periodKey: null,
          shares: [
            {
              id: 'sh-1',
              billId: 'b-1',
              userId: 'u2',
              amount: 50,
              amountSettled: 50,
              createdAt: '',
              updatedAt: '',
            },
          ],
        }),
      ],
      settlements: [],
      templates: [template],
      userId: 'u2',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
      thresholdDays: 3,
    });
    expect(paid).toEqual([]);

    const voided = SharedReminderService.build({
      receivedInvitations: [],
      bills: [bill({ status: 'VOID' })],
      settlements: [],
      templates: [],
      userId: 'u2',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
    });
    expect(voided).toEqual([]);
  });

  it('raises Pagos por confirmar for a PENDING settlement where the user is the creditor only', () => {
    const creditor = SharedReminderService.build({
      receivedInvitations: [],
      bills: [bill()],
      settlements: [settlement()],
      templates: [],
      userId: 'u1',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
    });
    expect(creditor.some((row) => row.kind === 'SETTLEMENT_PENDING')).toBe(
      true,
    );
    expect(
      creditor.find((row) => row.kind === 'SETTLEMENT_PENDING')?.title,
    ).toBe('Pagos por confirmar');

    const debtor = SharedReminderService.build({
      receivedInvitations: [],
      bills: [bill()],
      settlements: [settlement()],
      templates: [],
      userId: 'u2',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
    });
    expect(debtor.some((row) => row.kind === 'SETTLEMENT_PENDING')).toBe(false);
  });

  it('never requests browser Notification permission or calls an email transport', () => {
    const requestPermission = vi.fn();
    vi.stubGlobal('Notification', { requestPermission });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    SharedReminderService.build({
      receivedInvitations: [invitation],
      bills: [bill()],
      settlements: [settlement()],
      templates: [],
      userId: 'u1',
      currentDate: new Date('2026-01-10T12:00:00.000Z'),
      timezone: 'UTC',
    });

    expect(requestPermission).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
