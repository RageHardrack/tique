import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../../store/auth';
import { useExchangeRateStore } from '../../store/exchange-rates';
import { ApiClient } from '../../../infrastructure/api/api-client';
import SharedExpensesView from '../../views/SharedExpensesView.vue';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type {
  Household,
  HouseholdMember,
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

const layoutStub = { template: '<div><slot /></div>' };

const household: Household = {
  id: 'h1',
  name: 'Casa',
  role: 'OWNER',
  memberCount: 3,
  createdAt: '2026-01-01',
};

const members: HouseholdMember[] = [
  { id: 'u1', name: 'Daniel', email: 'daniel@example.com', role: 'OWNER' },
  { id: 'u2', name: 'Mamá', email: 'mama@example.com', role: 'MEMBER' },
  { id: 'u3', name: 'Ana', email: 'ana@example.com', role: 'MEMBER' },
];

const weeklyTemplate: SharedBillTemplate = {
  id: 't-weekly',
  householdId: 'h1',
  createdById: 'u1',
  name: 'Techo',
  estimatedAmount: 100,
  currency: 'USD',
  frequency: 'WEEKLY',
  customIntervalDays: null,
  nextDueDate: '2026-12-01',
  isActive: true,
  splitMethod: 'EQUAL',
  payerUserId: 'u1',
  createdAt: '',
  updatedAt: '',
  participants: [
    { userId: 'u1', splitValue: null },
    { userId: 'u2', splitValue: null },
    { userId: 'u3', splitValue: null },
  ],
};

describe('SharedExpensesView — projection wiring (AC43, AC44)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T12:00:00.000Z'));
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

    vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/households') return [household] as never;
      if (endpoint === '/invitations/me') return [] as never;
      if (endpoint === '/households/h1/members') return members as never;
      if (endpoint === '/households/h1/invitations') return [] as never;
      if (endpoint === '/households/h1/templates')
        return [weeklyTemplate] as never;
      if (endpoint === '/households/h1/bills') return [] as never;
      if (endpoint === '/households/h1/balances') return [] as never;
      return [] as never;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders Resumen totals and Gastos estimated lines from the weekly projection', async () => {
    const wrapper = mount(SharedExpensesView, {
      global: { stubs: { AppLayout: layoutStub, Teleport: true } },
      attachTo: document.body,
    });
    await flushPromises();

    // 5 WEEKLY occurrences * 100 USD = 500 USD * 3.75 = 1875 PEN.
    expect(wrapper.text()).toContain(CurrencyFormatter.format(1875, 'PEN'));

    await wrapper.get('[data-testid="tab-gastos"]').trigger('click');
    const estimatedLines = wrapper.findAll(
      '[data-testid="estimated-lines"] > div',
    );
    expect(estimatedLines).toHaveLength(5);
    expect(wrapper.text()).toContain('Estimado · Techo · 2026-12-01');
    expect(wrapper.text()).toContain('Estimado · Techo · 2026-12-29');
  });
});
