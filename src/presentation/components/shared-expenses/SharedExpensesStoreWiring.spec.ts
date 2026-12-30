import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import { useExchangeRateStore } from '../../store/exchange-rates';
import { ApiClient } from '../../../infrastructure/api/api-client';
import { useSharedExpensesStore } from '../../store/shared-expenses';
import { SharedBalanceService } from '../../../core/services/SharedBalanceService';
import type {
  Household,
  HouseholdInvitation,
  HouseholdMember,
  SharedBill,
  SharedBillTemplate,
} from '../../../core/entities/SharedExpense';

vi.mock('../../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const household: Household = {
  id: 'h-1',
  name: 'Casa',
  role: 'OWNER',
  memberCount: 2,
  createdAt: '2026-01-01',
};

const members: HouseholdMember[] = [
  { id: 'u1', name: 'Daniel', email: 'daniel@example.com', role: 'OWNER' },
  { id: 'u2', name: 'Mamá', email: 'mama@example.com', role: 'MEMBER' },
];

const template: SharedBillTemplate = {
  id: 't-1',
  householdId: 'h-1',
  createdById: 'u1',
  name: 'Alquiler',
  estimatedAmount: 900,
  currency: 'USD',
  frequency: 'MONTHLY',
  customIntervalDays: null,
  nextDueDate: '2026-12-06',
  isActive: true,
  splitMethod: 'EQUAL',
  payerUserId: 'u1',
  createdAt: '',
  updatedAt: '',
  participants: [
    { userId: 'u1', splitValue: null },
    { userId: 'u2', splitValue: null },
  ],
};

const bill: SharedBill = {
  id: 'b-1',
  householdId: 'h-1',
  templateId: 't-1',
  createdById: 'u1',
  payerUserId: 'u1',
  name: 'Alquiler',
  amount: 900,
  currency: 'USD',
  splitMethod: 'EQUAL',
  periodKey: '2026-12',
  status: 'OPEN',
  createdAt: '',
  updatedAt: '',
  shares: [
    {
      id: 'sh-u1',
      billId: 'b-1',
      userId: 'u1',
      amount: 450,
      amountSettled: 450,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'sh-u2',
      billId: 'b-1',
      userId: 'u2',
      amount: 450,
      amountSettled: 0,
      createdAt: '',
      updatedAt: '',
    },
  ],
  settlements: [
    {
      id: 's-1',
      billId: 'b-1',
      shareId: 'sh-u2',
      debtorUserId: 'u2',
      creditorUserId: 'u1',
      amount: 50,
      currency: 'USD',
      status: 'PENDING',
      markedByUserId: 'u2',
      markedAt: '',
      createdAt: '',
      updatedAt: '',
    },
  ],
};

const debtorBill: SharedBill = {
  id: 'b-2',
  householdId: 'h-1',
  templateId: null,
  createdById: 'u2',
  payerUserId: 'u2',
  name: 'Cena',
  amount: 100,
  currency: 'USD',
  splitMethod: 'EQUAL',
  periodKey: '2026-12',
  status: 'OPEN',
  createdAt: '',
  updatedAt: '',
  shares: [
    {
      id: 'sh-b2-u1',
      billId: 'b-2',
      userId: 'u1',
      amount: 100,
      amountSettled: 0,
      createdAt: '',
      updatedAt: '',
    },
  ],
  settlements: [],
};

const invitation: HouseholdInvitation = {
  id: 'inv-1',
  householdName: 'Familia',
  createdAt: '2026-12-01',
};

describe('shared-expenses store — SharedBalanceService and shared reminders wiring', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    const auth = useAuthStore();
    auth.accessToken = 'token-1';
    auth.user = {
      id: 'u1',
      email: 'daniel@example.com',
      name: 'Daniel',
      role: 'USER',
      timezone: 'UTC',
      createdAt: '',
    };
    const rates = useExchangeRateStore();
    rates.rates = { USD: 1, PEN: 3.75, VES: 39.5 };
    rates.baseCurrency = 'PEN';
  });

  it('exposes client-mirrored balances and the three shared reminder titles from loaded data', async () => {
    vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/households') return [household] as never;
      if (endpoint === '/invitations/me') return [invitation] as never;
      if (endpoint === '/households/h-1/members') return members as never;
      if (endpoint === '/households/h-1/invitations') return [] as never;
      if (endpoint === '/households/h-1/templates') return [template] as never;
      if (endpoint === '/households/h-1/bills')
        return [bill, debtorBill] as never;
      // Deliberately stale server rows: the client mirror must recompute from bills.
      if (endpoint === '/households/h-1/balances') {
        return [
          {
            householdId: 'h-1',
            currency: 'USD',
            counterpartyUserId: 'u2',
            counterpartyName: 'Mamá',
            youOwe: 0,
            theyOwe: 999,
          },
        ] as never;
      }
      return [] as never;
    });

    const store = useSharedExpensesStore();
    await store.initialize();

    const expected = SharedBalanceService.compute({
      userId: 'u1',
      baseCurrency: 'PEN',
      convertFn: (amount, from, to) =>
        useExchangeRateStore().convert(amount, from, to),
      households: [household],
      bills: [bill, debtorBill],
      shares: [...bill.shares, ...debtorBill.shares],
      settlements: bill.settlements,
      members,
    });
    expect(store.computedBalances).toEqual(expected);
    expect(store.computedBalances[0].theyOweYou).toBe(450);
    expect(store.computedBalances[0].theyOweYouBase).toBe(1687.5);
    expect(store.computedBalances[0].youOweThem).toBe(100);

    expect(store.sharedReminders.map((row) => row.title)).toContain(
      'Tienes invitaciones pendientes',
    );
    expect(store.sharedReminders.map((row) => row.title)).toContain(
      'Tienes gastos compartidos por pagar',
    );
    expect(store.sharedReminders.map((row) => row.title)).toContain(
      'Pagos por confirmar',
    );
  });
});
