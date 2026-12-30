import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../store/auth';
import SharedExpensesView from './SharedExpensesView.vue';
import { useExchangeRateStore } from '../store/exchange-rates';
import { ApiClient } from '../../infrastructure/api/api-client';
import { CurrencyFormatter } from '../../core/services/CurrencyFormatter';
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

const layoutStub = {
  template: '<div><slot /></div>',
};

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
  memberCount: 2,
  createdAt: '2026-01-02',
};

const m1: HouseholdMember[] = [
  { id: 'u1', name: 'Daniel', email: 'daniel@example.com', role: 'OWNER' },
  { id: 'u2', name: 'Mamá', email: 'mama@example.com', role: 'MEMBER' },
];
const m2: HouseholdMember[] = [
  { id: 'u1', name: 'Daniel', email: 'daniel@example.com', role: 'OWNER' },
  { id: 'u3', name: 'Ana', email: 'ana@example.com', role: 'MEMBER' },
];

const template: SharedBillTemplate = {
  id: 't1',
  householdId: 'h1',
  createdById: 'u1',
  name: 'Alquiler',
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
  participants: [
    { userId: 'u1', splitValue: null },
    { userId: 'u2', splitValue: null },
  ],
};

function makeBill(overrides: Partial<SharedBill>): SharedBill {
  return {
    id: 'b1',
    householdId: 'h1',
    templateId: 't1',
    createdById: 'u1',
    payerUserId: 'u1',
    name: 'Alquiler',
    amount: 900,
    currency: 'USD',
    splitMethod: 'EQUAL',
    periodKey: '2026-12',
    status: 'OPEN',
    createdAt: '2026-12-01',
    updatedAt: '2026-12-01',
    shares: [
      {
        id: 'sh-u1',
        billId: 'b1',
        userId: 'u1',
        amount: 450,
        amountSettled: 450,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'sh-u2',
        billId: 'b1',
        userId: 'u2',
        amount: 450,
        amountSettled: 0,
        createdAt: '',
        updatedAt: '',
      },
    ],
    settlements: [],
    ...overrides,
  };
}

const receivedInvitation: HouseholdInvitation = {
  id: 'inv-1',
  householdName: 'Familia',
  invitedByName: 'Mamá',
  createdAt: '2026-01-03',
};

function setUser(id = 'u1') {
  const auth = useAuthStore();
  auth.user = {
    id,
    email: `${id}@example.com`,
    name: id === 'u1' ? 'Daniel' : 'Mamá',
    role: 'USER',
    timezone: 'UTC',
    createdAt: '',
  };
  auth.accessToken = 'token-1';
}

function mountView() {
  return mount(SharedExpensesView, {
    global: { stubs: { AppLayout: layoutStub, Teleport: true } },
    attachTo: document.body,
  });
}

function mockHouseholds(handler: (endpoint: string) => unknown) {
  vi.mocked(ApiClient.get).mockImplementation(
    async (endpoint: string) => handler(endpoint) as never,
  );
}

describe('SharedExpensesView.vue (Slice S4)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.clearAllMocks();
    setUser('u1');
    const rates = useExchangeRateStore();
    rates.rates = { USD: 1, PEN: 3.75, VES: 39.5 };
    rates.baseCurrency = 'PEN';
  });

  it('renders the header, the four tabs in order and the no-household empty state', async () => {
    mockHouseholds(() => []);
    const wrapper = mountView();
    await flushPromises();

    const text = wrapper.text();
    expect(text).toContain('Gastos compartidos');
    expect(text).toContain('Aún no perteneces a ningún hogar');
    expect(text).toContain('Crear hogar');

    const tabs = wrapper.findAll('[role="tab"]').map((tab) => tab.text());
    expect(tabs.map((label) => label.replace(/\s*\d+\s*$/, ''))).toEqual([
      'Resumen',
      'Gastos',
      'Plantillas',
      'Invitaciones',
    ]);
    expect(wrapper.text()).not.toContain('Facturas');
  });

  it('shows the household selector for two households and reloads only the selected household data (D16)', async () => {
    mockHouseholds((endpoint) => {
      if (endpoint === '/households') return [h1, h2];
      if (endpoint === '/invitations/me') return [];
      if (endpoint === '/households/h1/members') return m1;
      if (endpoint === '/households/h2/members') return m2;
      if (endpoint === '/households/h1/templates') return [template];
      if (endpoint === '/households/h2/templates') return [];
      if (endpoint === '/households/h1/bills')
        return [makeBill({ id: 'b1', name: 'Alquiler Casa' })];
      if (endpoint === '/households/h2/bills')
        return [
          makeBill({
            id: 'b2',
            householdId: 'h2',
            name: 'Internet Oficina',
            templateId: null,
          }),
        ];
      if (endpoint === '/households/h1/balances')
        return [
          {
            householdId: 'h1',
            currency: 'USD',
            counterpartyUserId: 'u2',
            counterpartyName: 'Mamá',
            youOwe: 0,
            theyOwe: 10,
          } satisfies HouseholdBalance,
        ];
      if (endpoint === '/households/h2/balances')
        return [
          {
            householdId: 'h2',
            currency: 'USD',
            counterpartyUserId: 'u3',
            counterpartyName: 'Ana',
            youOwe: 0,
            theyOwe: 20,
          } satisfies HouseholdBalance,
        ];
      return [];
    });

    const wrapper = mountView();
    await flushPromises();

    const selector = wrapper.get('[data-testid="household-selector"]');
    expect(selector.text()).toContain('Casa');
    expect(selector.text()).toContain('Oficina');
    expect(wrapper.text()).toContain('Mamá');
    expect(wrapper.text()).toContain('Mamá te debe');
    expect(wrapper.text()).not.toContain('Ana te debe');

    await selector.setValue('h2');
    await flushPromises();

    expect(wrapper.text()).toContain('Ana te debe');
    expect(wrapper.text()).not.toContain('Mamá te debe');

    await wrapper.get('[data-testid="tab-gastos"]').trigger('click');
    expect(wrapper.text()).toContain('Internet Oficina');
    expect(wrapper.text()).not.toContain('Alquiler Casa');
  });

  it('lists received invitations and lets the invitee accept or reject them', async () => {
    let invitations: HouseholdInvitation[] = [
      receivedInvitation,
      { ...receivedInvitation, id: 'inv-2', householdName: ' amigos' },
    ];
    mockHouseholds((endpoint) => {
      if (endpoint === '/households') return [h1];
      if (endpoint === '/invitations/me') return invitations;
      if (endpoint === '/households/h1/members') return m1;
      return [];
    });
    vi.mocked(ApiClient.post).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/invitations/inv-1/accept') {
        invitations = [invitations[1]];
        return { id: 'inv-1', status: 'ACCEPTED' } as never;
      }
      if (endpoint === '/invitations/inv-2/decline') {
        invitations = [];
        return { id: 'inv-2', status: 'DECLINED' } as never;
      }
      return {} as never;
    });

    const wrapper = mountView();
    await flushPromises();
    await wrapper.get('[data-testid="tab-invitaciones"]').trigger('click');

    expect(wrapper.text()).toContain('Invitaciones pendientes');
    expect(wrapper.text()).toContain('Familia');

    await wrapper
      .get('[data-testid="accept-invitation-inv-1"]')
      .trigger('click');
    await flushPromises();
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/invitations/inv-1/accept',
      {},
      'token-1',
    );

    await wrapper
      .get('[data-testid="decline-invitation-inv-2"]')
      .trigger('click');
    await flushPromises();
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/invitations/inv-2/decline',
      {},
      'token-1',
    );
  });

  it('shows Invitación enviada for a valid email and the API message verbatim for a malformed one', async () => {
    let sentInvitations: HouseholdInvitation[] = [];
    mockHouseholds((endpoint) => {
      if (endpoint === '/households') return [h1];
      if (endpoint === '/invitations/me') return [];
      if (endpoint === '/households/h1/members') return m1;
      if (endpoint === '/households/h1/invitations') return sentInvitations;
      return [];
    });
    vi.mocked(ApiClient.post).mockImplementationOnce(async () => {
      sentInvitations = [
        {
          id: 'inv-sent',
          invitedEmail: 'mama@example.com',
          status: 'PENDING',
          invitedByName: 'Daniel',
          createdAt: '',
        },
      ];
      return { id: 'inv-sent', status: 'PENDING' } as never;
    });

    const wrapper = mountView();
    await flushPromises();
    await wrapper.get('[data-testid="tab-invitaciones"]').trigger('click');

    const input = wrapper.get('[data-testid="invite-email-input"]');
    await input.setValue('mama@example.com');
    await wrapper.get('[data-testid="invite-form"]').trigger('submit');
    await flushPromises();

    expect(ApiClient.post).toHaveBeenCalledWith(
      '/households/h1/invitations',
      { email: 'mama@example.com' },
      'token-1',
    );
    expect(ApiClient.get).toHaveBeenCalledWith(
      '/households/h1/invitations',
      'token-1',
    );
    expect(wrapper.text()).toContain('Invitación enviada');
    expect(wrapper.text()).toContain('mama@example.com');

    vi.mocked(ApiClient.post).mockRejectedValueOnce(
      new Error('email must be an email'),
    );
    await input.setValue('foo@');
    await wrapper.get('[data-testid="invite-form"]').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('email must be an email');
    expect(wrapper.text()).not.toContain('Invitación enviada');
  });

  it('updates the payer category via PATCH bills before confirming a settlement with ledger', async () => {
    const payerBill = makeBill({
      id: 'b-partial',
      name: 'Luz',
      status: 'PARTIAL',
      payerUserId: 'u1',
      shares: [
        {
          id: 'sh-1',
          billId: 'b-partial',
          userId: 'u1',
          amount: 100,
          amountSettled: 100,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'sh-2',
          billId: 'b-partial',
          userId: 'u2',
          amount: 100,
          amountSettled: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
      settlements: [
        {
          id: 'st-1',
          billId: 'b-partial',
          shareId: 'sh-2',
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
    });
    mockHouseholds((endpoint) => {
      if (endpoint === '/households') return [h1];
      if (endpoint === '/invitations/me') return [];
      if (endpoint === '/households/h1/members') return m1;
      if (endpoint === '/households/h1/templates') return [];
      if (endpoint === '/households/h1/bills') return [payerBill];
      if (endpoint === '/households/h1/balances') return [];
      if (endpoint === '/households/h1/invitations') return [];
      if (endpoint === '/accounts?userId=u1')
        return [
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
      if (endpoint === '/categories?userId=u1')
        return [
          {
            id: 'cat-own',
            userId: 'u1',
            name: 'Casa',
            type: 'EXPENSE',
            createdAt: '',
            updatedAt: '',
          },
        ];
      return [];
    });
    vi.mocked(ApiClient.patch).mockResolvedValueOnce({
      ...payerBill,
      payerCategoryId: 'cat-own',
    } as never);
    vi.mocked(ApiClient.post).mockResolvedValueOnce({} as never);

    const wrapper = mountView();
    await flushPromises();
    await wrapper.get('[data-testid="tab-gastos"]').trigger('click');
    await wrapper.get('[data-testid="bill-row-b-partial"]').trigger('click');
    const confirmButton = wrapper
      .findAll('button')
      .find((button) => button.text() === 'Confirmar pago');
    await confirmButton!.trigger('click');
    await flushPromises();

    const dialog = wrapper.get('[role="dialog"]');
    const ledgerCheckbox = dialog.get('input[type="checkbox"]');
    await ledgerCheckbox.setValue(true);
    await dialog.get('form').trigger('submit');
    await flushPromises();

    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/households/h1/bills/b-partial',
      { payerCategoryId: 'cat-own' },
      'token-1',
    );
    expect(ApiClient.post).toHaveBeenCalledWith(
      '/settlements/st-1/confirm',
      { creditorAccountId: 'acc-own' },
      'token-1',
    );
    const patchOrder = vi.mocked(ApiClient.patch).mock.invocationCallOrder[0];
    const postOrder = vi.mocked(ApiClient.post).mock.invocationCallOrder[0];
    expect(patchOrder).toBeLessThan(postOrder);
  });

  it('shows the bills list with status badges, Estimado/Real and creditor settlement actions (AC39)', async () => {
    mockHouseholds((endpoint) => {
      if (endpoint === '/households') return [h1];
      if (endpoint === '/invitations/me') return [];
      if (endpoint === '/households/h1/members') return m1;
      if (endpoint === '/households/h1/templates') return [template];
      if (endpoint === '/households/h1/bills')
        return [
          makeBill({
            id: 'b-open',
            name: 'Alquiler',
            status: 'OPEN',
            payerCategoryId: 'cat-secret',
            payerTransactionId: 'tx-secret',
          }),
          makeBill({
            id: 'b-partial',
            name: 'Luz',
            status: 'PARTIAL',
            shares: [
              {
                id: 'sh-1',
                billId: 'b-partial',
                userId: 'u1',
                amount: 100,
                amountSettled: 100,
                createdAt: '',
                updatedAt: '',
              },
              {
                id: 'sh-2',
                billId: 'b-partial',
                userId: 'u2',
                amount: 100,
                amountSettled: 0,
                createdAt: '',
                updatedAt: '',
              },
            ],
            settlements: [
              {
                id: 'st-1',
                billId: 'b-partial',
                shareId: 'sh-2',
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
          }),
          makeBill({ id: 'b-settled', name: 'Agua', status: 'SETTLED' }),
          makeBill({ id: 'b-void', name: 'Viejo', status: 'VOID' }),
        ];
      if (endpoint === '/households/h1/balances') return [];
      return [];
    });

    const wrapper = mountView();
    await flushPromises();
    await wrapper.get('[data-testid="tab-gastos"]').trigger('click');

    const text = wrapper.text();
    expect(text).toContain('Estimado');
    expect(text).toContain('Real');
    expect(text).toContain('Diferencia');
    expect(text).toContain('Abierto');
    expect(text).toContain('Parcial');
    expect(text).toContain('Liquidado');
    expect(text).toContain('Anulado');
    expect(text).toContain('Confirmar pago');
    expect(text).toContain('Rechazar');
    expect(text).toContain('Pendiente de confirmación');
    expect(text).toContain('Registrar pago');
    expect(wrapper.html()).not.toContain('cat-secret');
    expect(wrapper.html()).not.toContain('tx-secret');
  });

  it('shows Marcar como pagado to the debtor (AC39)', async () => {
    setUser('u2');
    mockHouseholds((endpoint) => {
      if (endpoint === '/households') return [h1];
      if (endpoint === '/invitations/me') return [];
      if (endpoint === '/households/h1/members') return m1;
      if (endpoint === '/households/h1/templates') return [template];
      if (endpoint === '/households/h1/bills')
        return [makeBill({ id: 'b-open', name: 'Alquiler' })];
      if (endpoint === '/households/h1/balances') return [];
      return [];
    });

    const wrapper = mountView();
    await flushPromises();
    await wrapper.get('[data-testid="tab-gastos"]').trigger('click');

    expect(wrapper.text()).toContain('Marcar como pagado');
  });

  it('renders per-person balances in the viewer base currency and Todo al día when empty (AC40)', async () => {
    const balances: HouseholdBalance[] = [
      {
        householdId: 'h1',
        currency: 'USD',
        counterpartyUserId: 'u2',
        counterpartyName: 'Mamá',
        youOwe: 0,
        theyOwe: 10,
      },
      {
        householdId: 'h1',
        currency: 'USD',
        counterpartyUserId: 'u3',
        counterpartyName: 'Papá',
        youOwe: 5,
        theyOwe: 0,
      },
    ];
    mockHouseholds((endpoint) => {
      if (endpoint === '/households') return [h1];
      if (endpoint === '/invitations/me') return [];
      if (endpoint === '/households/h1/members') return m1;
      if (endpoint === '/households/h1/balances') return balances;
      return [];
    });

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.text()).toContain(
      `Mamá te debe ${CurrencyFormatter.format(37.5, 'PEN')}`,
    );
    expect(wrapper.text()).toContain(
      `Le debes ${CurrencyFormatter.format(18.75, 'PEN')} a Papá`,
    );

    vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/households') return [h1] as never;
      if (endpoint === '/invitations/me') return [] as never;
      if (endpoint === '/households/h1/members') return m1 as never;
      if (endpoint === '/households/h1/balances') return [] as never;
      return [] as never;
    });
    setActivePinia(createPinia());
    setUser('u1');
    const fresh = mountView();
    await flushPromises();
    expect(fresh.text()).toContain('Todo al día');
  });
});
