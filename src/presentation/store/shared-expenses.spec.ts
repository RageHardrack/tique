import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from './auth';
import { useSharedExpensesStore } from './shared-expenses';
import { ApiClient } from '../../infrastructure/api/api-client';
import type {
  Household,
  HouseholdBalance,
  HouseholdInvitation,
  HouseholdMember,
  SharedBill,
  SharedBillTemplate,
} from '../../core/entities/SharedExpense';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const h1: Household = {
  id: 'h1',
  name: 'Casa',
  role: 'OWNER',
  memberCount: 2,
  createdAt: '2026-01-01',
};
const h2: Household = {
  id: 'h2',
  name: 'Oficina',
  role: 'MEMBER',
  memberCount: 3,
  createdAt: '2026-01-02',
};

const member = (id: string, name: string): HouseholdMember => ({
  id,
  name,
  email: `${id}@example.com`,
  role: id === 'u1' ? 'OWNER' : 'MEMBER',
  joinedAt: '2026-01-01',
});

const template = (
  id: string,
  householdId: string,
  name: string,
): SharedBillTemplate => ({
  id,
  householdId,
  createdById: 'u1',
  name,
  estimatedAmount: 900,
  currency: 'USD',
  frequency: 'MONTHLY',
  customIntervalDays: null,
  nextDueDate: '2026-12-01',
  isActive: true,
  splitMethod: 'EQUAL',
  payerUserId: 'u1',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  participants: [{ userId: 'u1', splitValue: null }],
});

const bill = (id: string, householdId: string, name: string): SharedBill => ({
  id,
  householdId,
  templateId: null,
  createdById: 'u1',
  payerUserId: 'u1',
  name,
  amount: 100,
  currency: 'USD',
  splitMethod: 'EQUAL',
  periodKey: null,
  status: 'OPEN',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  shares: [],
  settlements: [],
});

const receivedInvitation: HouseholdInvitation = {
  id: 'inv-1',
  householdName: 'Familia',
  invitedByName: 'Mamá',
  createdAt: '2026-01-03',
};

const sentInvitation: HouseholdInvitation = {
  id: 'inv-sent-1',
  invitedEmail: 'mama@example.com',
  status: 'PENDING',
  invitedByName: 'Daniel',
  createdAt: '2026-01-04',
};

const balance = (householdId: string): HouseholdBalance => ({
  householdId,
  currency: 'USD',
  counterpartyUserId: 'u2',
  counterpartyName: 'Mamá',
  youOwe: 0,
  theyOwe: 10,
});

describe('useSharedExpensesStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    localStorage.clear();
    const auth = useAuthStore();
    auth.accessToken = 'token-1';
  });

  function mockHouseholdApis(
    sent: { h1: HouseholdInvitation[]; h2: HouseholdInvitation[] } = {
      h1: [],
      h2: [],
    },
  ) {
    vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/households') return [h1, h2] as never;
      if (endpoint === '/invitations/me') return [receivedInvitation] as never;
      if (endpoint === '/households/h1/invitations') return sent.h1 as never;
      if (endpoint === '/households/h2/invitations') return sent.h2 as never;
      if (endpoint === '/households/h1/members')
        return [member('u1', 'Daniel'), member('u2', 'Mamá')] as never;
      if (endpoint === '/households/h2/members')
        return [member('u1', 'Daniel'), member('u3', 'Ana')] as never;
      if (endpoint === '/households/h1/templates')
        return [template('t1', 'h1', 'Alquiler')] as never;
      if (endpoint === '/households/h2/templates')
        return [template('t2', 'h2', 'Oficina')] as never;
      if (endpoint === '/households/h1/bills')
        return [bill('b1', 'h1', 'Supermercado')] as never;
      if (endpoint === '/households/h2/bills')
        return [bill('b2', 'h2', 'Internet')] as never;
      if (endpoint === '/households/h1/balances')
        return [balance('h1')] as never;
      if (endpoint === '/households/h2/balances')
        return [balance('h2')] as never;
      return [] as never;
    });
  }

  it('initializes households and received invitations, then loads the first household', async () => {
    mockHouseholdApis({ h1: [sentInvitation], h2: [] });
    const store = useSharedExpensesStore();

    await store.initialize();

    expect(ApiClient.get).toHaveBeenCalledWith('/households', 'token-1');
    expect(ApiClient.get).toHaveBeenCalledWith('/invitations/me', 'token-1');
    expect(store.households).toEqual([h1, h2]);
    expect(store.activeHouseholdId).toBe('h1');
    expect(store.receivedInvitations).toEqual([receivedInvitation]);
    expect(store.sentInvitations).toEqual([sentInvitation]);
    expect(store.members.map((m) => m.id)).toEqual(['u1', 'u2']);
    expect(store.templates.map((t) => t.id)).toEqual(['t1']);
    expect(store.bills.map((b) => b.id)).toEqual(['b1']);
    expect(store.balances).toEqual([balance('h1')]);
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/members',
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/templates',
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/bills',
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/balances',
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/invitations',
      'token-1',
    );
    expect(store.error).toBeNull();
  });

  it('switching household reloads members, templates, bills, balances and sent invitations for that household only', async () => {
    const sentH2: HouseholdInvitation = {
      ...sentInvitation,
      id: 'inv-h2',
      invitedEmail: 'ana@example.com',
    };
    mockHouseholdApis({ h1: [sentInvitation], h2: [sentH2] });
    const store = useSharedExpensesStore();
    await store.initialize();
    vi.mocked(ApiClient.get).mockClear();

    await store.selectHousehold('h2');

    expect(store.activeHouseholdId).toBe('h2');
    expect(store.members.map((m) => m.id)).toEqual(['u1', 'u3']);
    expect(store.templates.map((t) => t.id)).toEqual(['t2']);
    expect(store.bills.map((b) => b.id)).toEqual(['b2']);
    expect(store.balances).toEqual([balance('h2')]);
    expect(store.sentInvitations).toEqual([sentH2]);
    expect(store.bills.some((b) => b.householdId === 'h1')).toBe(false);
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h2/members',
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h2/invitations',
      'token-1',
    );
    expect(ApiClient.get).not.toHaveBeenCalledWith(
      '/households/h1/bills',
      'token-1',
    );
  });

  it('loads sent invitations from the API after a successful invite', async () => {
    const sentH1: HouseholdInvitation[] = [];
    mockHouseholdApis({ h1: sentH1, h2: [] });
    vi.mocked(ApiClient.post).mockImplementationOnce(async () => {
      sentH1.push(sentInvitation);
      return { id: sentInvitation.id, status: 'PENDING' } as never;
    });

    const store = useSharedExpensesStore();
    await store.initialize();
    await store.inviteByEmail('mama@example.com');

    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/invitations',
      { email: 'mama@example.com' },
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/invitations',
      'token-1',
    );
    expect(store.sentInvitations).toEqual([sentInvitation]);
  });

  it('records the API validation message verbatim and adds no sent invitation on invite failure', async () => {
    mockHouseholdApis();
    vi.mocked(ApiClient.post).mockRejectedValueOnce(
      new Error('email must be an email'),
    );

    const store = useSharedExpensesStore();
    await store.initialize();

    await expect(store.inviteByEmail('foo@')).rejects.toThrow(
      'email must be an email',
    );
    expect(store.error).toBe('email must be an email');
    expect(store.sentInvitations).toHaveLength(0);
  });

  it('removes a sent invitation on cancel and reloads the server list', async () => {
    const sentH1: HouseholdInvitation[] = [sentInvitation];
    mockHouseholdApis({ h1: sentH1, h2: [] });
    vi.mocked(ApiClient.delete).mockImplementationOnce(async () => {
      sentH1.length = 0;
      return {} as never;
    });

    const store = useSharedExpensesStore();
    await store.initialize();
    await store.cancelInvitation(sentInvitation.id);

    expect(ApiClient.delete).toHaveBeenCalledWith(
      '/households/h1/invitations/inv-sent-1',
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/invitations',
      'token-1',
    );
    expect(store.sentInvitations).toHaveLength(0);
  });

  it('updates the payer category through PATCH bills and keeps the returned bill', async () => {
    mockHouseholdApis();
    const updated = {
      ...bill('b1', 'h1', 'Supermercado'),
      payerCategoryId: 'cat-own',
    };
    vi.mocked(ApiClient.patch).mockResolvedValueOnce(updated as never);

    const store = useSharedExpensesStore();
    await store.initialize();
    await store.updateBillPayerCategory('b1', 'cat-own');

    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/households/h1/bills/b1',
      { payerCategoryId: 'cat-own' },
      'token-1',
    );
    expect(store.bills.find((row) => row.id === 'b1')?.payerCategoryId).toBe(
      'cat-own',
    );
  });

  it('accepts an invitation and refreshes the session invitations and households', async () => {
    mockHouseholdApis();
    vi.mocked(ApiClient.post).mockResolvedValueOnce({
      id: 'inv-1',
      status: 'ACCEPTED',
    } as never);

    const store = useSharedExpensesStore();
    await store.initialize();
    await store.acceptInvitation('inv-1');

    expect(ApiClient.post).toHaveBeenCalledWith(
      '/invitations/inv-1/accept',
      {},
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith('/invitations/me', 'token-1');
    expect(ApiClient.get).toHaveBeenCalledWith('/households', 'token-1');
  });

  it('keeps the session error when loading a household fails', async () => {
    vi.mocked(ApiClient.get).mockRejectedValueOnce(
      new Error('Guilliman caído'),
    );

    const store = useSharedExpensesStore();
    await store.initialize();

    expect(store.error).toBe('Guilliman caído');
    expect(store.households).toEqual([]);
  });
});
