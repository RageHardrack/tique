import { createPinia, setActivePinia } from 'pinia';

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '../../store/auth';
import MonthlyPlanPanel from './MonthlyPlanPanel.vue';
import type { Budget } from '../../../core/entities/Budget';
import type { Account } from '../../../core/entities/Account';
import type { SavingsGoal } from '../../../core/entities/Goal';
import type { Category } from '../../../core/entities/Category';
import type { Transaction } from '../../../core/entities/Transaction';
import type { Subscription } from '../../../core/entities/Subscription';
import { CurrencyConverter } from '../../../core/services/CurrencyConverter';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  signIn('UTC');
});

function signIn(timezone: string | null): void {
  useAuthStore().user = {
    id: 'u1',
    email: 'u1@example.com',
    role: 'USER',
    timezone,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

const now = new Date();
const YEAR = now.getUTCFullYear();
const MONTH = now.getUTCMonth() + 1;
const MONTH_KEY = `${YEAR}-${String(MONTH).padStart(2, '0')}`;
const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Setiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function makeProps(overrides: Record<string, unknown> = {}) {
  return {
    transactions: [] as Transaction[],
    categories: [] as Category[],
    budgets: [] as Budget[],
    subscriptions: [] as Subscription[],
    recurringIncomes: [] as RecurringIncome[],
    goals: [] as SavingsGoal[],
    loans: [],
    accounts: [] as Account[],
    accountsCurrencyMap: {} as Record<string, string>,
    baseCurrency: 'USD' as const,
    convertFn: (amount: number, from: string, to: string) =>
      CurrencyConverter.convert(amount, from, to),
    ...overrides,
  };
}

function findButton(wrapper: ReturnType<typeof mount>, text: string) {
  const button = wrapper
    .findAll('button')
    .find((candidate) => candidate.text().includes(text));
  if (!button) throw new Error(`button not found: ${text}`);
  return button;
}

describe('MonthlyPlanPanel.vue (criterion 23)', () => {
  it('renders the Spanish plan layout, captions and sections', () => {
    const category: Category = {
      id: 'cat-food',
      userId: 'u1',
      name: 'Comida',
      type: 'EXPENSE',
      createdAt: '',
      updatedAt: '',
    };
    const income: RecurringIncome = {
      id: 'ri-1',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: null,
      name: 'Sueldo',
      amount: 2000,
      isEstimated: true,
      currency: 'USD',
      frequency: 'MONTHLY',
      customIntervalDays: null,
      nextDueDate: `${MONTH_KEY}-05`,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    };
    const goal: SavingsGoal = {
      id: 'goal-1',
      userId: 'u1',
      name: 'Viaje',
      targetAmount: 1200,
      currentAmount: 0,
      currency: 'USD',
      targetDate: `${YEAR}-12-15`,
      color: null,
      icon: null,
      priority: 'MEDIUM',
      isCompleted: false,
      createdAt: '',
      updatedAt: '',
    };

    const wrapper = mount(MonthlyPlanPanel, {
      props: makeProps({
        categories: [category],
        recurringIncomes: [income],
        goals: [goal],
        budgets: [
          {
            id: 'b-1',
            userId: 'u1',
            categoryId: 'cat-food',
            amount: 500,
            currency: 'USD',
            period: 'MONTHLY',
            createdAt: '',
            updatedAt: '',
          },
        ],
        accountsCurrencyMap: { 'acc-1': 'USD' },
      }),
    });

    const text = wrapper.text();
    expect(text).toContain(`Plan del mes — ${MONTH_NAMES[MONTH - 1]} ${YEAR}`);
    expect(text).toContain('Ingresos esperados');
    expect(text).toContain('Gastos fijos y presupuestos');
    expect(text).toContain('Cuotas de préstamos');
    expect(text).toContain('Pagos de tarjetas');
    expect(text).toContain('Ahorro planificado');
    expect(text).toContain('Ya contado en tus categorías');
    expect(text).toContain('Sin registro fechado de aportes');
    expect(text).toContain('Real: —');
    expect(text).toContain('Estimado');
    expect(text).toContain('Ingreso');
    expect(text).toContain('Planificado');
    expect(text).toContain('Diferencia');
  });

  it('shows the deficit state for a negative free amount', () => {
    const wrapper = mount(MonthlyPlanPanel, {
      props: makeProps({
        categories: [
          {
            id: 'cat-food',
            userId: 'u1',
            name: 'Comida',
            type: 'EXPENSE',
            createdAt: '',
            updatedAt: '',
          },
        ],
        budgets: [
          {
            id: 'b-1',
            userId: 'u1',
            categoryId: 'cat-food',
            amount: 500,
            currency: 'USD',
            period: 'MONTHLY',
            createdAt: '',
            updatedAt: '',
          },
        ],
      }),
    });

    expect(wrapper.text()).toContain('Déficit del mes');
    expect(wrapper.text()).not.toContain('Libre para imprevistos');
  });

  it('shows the free amount when it is not negative', () => {
    const wrapper = mount(MonthlyPlanPanel, {
      props: makeProps({
        recurringIncomes: [
          {
            id: 'ri-1',
            userId: 'u1',
            accountId: 'acc-1',
            categoryId: null,
            name: 'Sueldo',
            amount: 2000,
            isEstimated: false,
            currency: 'USD',
            frequency: 'MONTHLY',
            customIntervalDays: null,
            nextDueDate: `${MONTH_KEY}-05`,
            isActive: true,
            createdAt: '',
            updatedAt: '',
          },
        ],
      }),
    });

    expect(wrapper.text()).toContain('Libre para imprevistos');
    expect(wrapper.text()).not.toContain('Déficit del mes');
  });

  it('disables Mes anterior on the current month with no past month reachable (D10)', async () => {
    const wrapper = mount(MonthlyPlanPanel, { props: makeProps() });

    const previous = findButton(wrapper, 'Mes anterior');
    expect(previous.attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain(
      `Plan del mes — ${MONTH_NAMES[MONTH - 1]} ${YEAR}`,
    );

    // A direct click on the disabled control leaves the selection untouched.
    await previous.trigger('click');
    expect(wrapper.text()).toContain(
      `Plan del mes — ${MONTH_NAMES[MONTH - 1]} ${YEAR}`,
    );

    await findButton(wrapper, 'Mes siguiente').trigger('click');
    const nextMonth = MONTH === 12 ? 1 : MONTH + 1;
    const nextYear = MONTH === 12 ? YEAR + 1 : YEAR;
    expect(wrapper.text()).toContain(
      `Plan del mes — ${MONTH_NAMES[nextMonth - 1]} ${nextYear}`,
    );
    expect(
      findButton(wrapper, 'Mes anterior').attributes('disabled'),
    ).toBeUndefined();

    await findButton(wrapper, 'Mes actual').trigger('click');
    expect(wrapper.text()).toContain(
      `Plan del mes — ${MONTH_NAMES[MONTH - 1]} ${YEAR}`,
    );
    expect(
      findButton(wrapper, 'Mes anterior').attributes('disabled'),
    ).toBeDefined();
  });

  it('shows the due day or Día de pago no configurado and the budget warning copy', () => {
    const wrapper = mount(MonthlyPlanPanel, {
      props: makeProps({
        categories: [
          {
            id: 'cat-food',
            userId: 'u1',
            name: 'Comida',
            type: 'EXPENSE',
            createdAt: '',
            updatedAt: '',
          },
        ],
        budgets: [
          {
            id: 'b-1',
            userId: 'u1',
            categoryId: 'cat-food',
            amount: 100,
            currency: 'USD',
            period: 'MONTHLY',
            createdAt: '',
            updatedAt: '',
          },
        ],
        subscriptions: [
          {
            id: 'sub-1',
            userId: 'u1',
            accountId: 'acc-1',
            categoryId: 'cat-food',
            name: 'Comida a domicilio',
            amount: 300,
            currency: 'USD',
            frequency: 'MONTHLY',
            customIntervalDays: null,
            nextDueDate: `${MONTH_KEY}-05`,
            isActive: true,
            createdAt: '',
            updatedAt: '',
          },
        ],
        accounts: [
          {
            id: 'card-1',
            userId: 'u1',
            name: 'Visa',
            type: 'CREDIT_CARD',
            balance: 0,
            currency: 'USD',
            paymentDueDay: 5,
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'card-2',
            userId: 'u1',
            name: 'Mastercard',
            type: 'CREDIT_CARD',
            balance: 0,
            currency: 'USD',
            paymentDueDay: null,
            createdAt: '',
            updatedAt: '',
          },
        ],
        accountsCurrencyMap: {
          'acc-1': 'USD',
          'card-1': 'USD',
          'card-2': 'USD',
        },
      }),
    });

    const text = wrapper.text();
    expect(text).toContain(
      'Las suscripciones de esta categoría superan el presupuesto',
    );
    expect(text).toContain('Día 5');
    expect(text).toContain('Día de pago no configurado');
  });

  it('converts actual rows with the supplied rate table, not the hardcoded defaults', () => {
    const liveRates = { USD: 1, PEN: 3.4, VES: 39.5 };
    const wrapper = mount(MonthlyPlanPanel, {
      props: makeProps({
        exchangeRates: liveRates,
        convertFn: (amount: number, from: string, to: string) =>
          CurrencyConverter.convert(amount, from, to, liveRates),
        accountsCurrencyMap: { 'acc-pen': 'PEN' },
        transactions: [
          {
            id: 'tx-pen',
            userId: 'u1',
            accountId: 'acc-pen',
            amount: 340,
            type: 'INCOME',
            date: `${MONTH_KEY}-10T12:00:00.000Z`,
            createdAt: '',
            updatedAt: '',
          } as Transaction,
        ],
      }),
    });

    const text = wrapper.text();
    // 340 PEN / 3.40 = 100 USD; the hardcoded 3.75 default gives 90.67.
    expect(text).toContain(CurrencyFormatter.format(100, 'USD'));
    expect(text).not.toContain(CurrencyFormatter.format(90.67, 'USD'));
  });
});
