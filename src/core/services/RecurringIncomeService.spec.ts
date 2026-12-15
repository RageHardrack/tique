import { describe, expect, it } from 'vitest';

import type { Account } from '../entities/Account';
import type { Category } from '../entities/Category';
import { RecurringIncomeService } from './RecurringIncomeService';
import type {
  RecurringIncome,
  RecurringIncomeInput,
} from '../entities/RecurringIncome';

const accounts: Account[] = [
  {
    id: 'acc-1',
    userId: 'u1',
    name: 'Cuenta Sueldo',
    type: 'CHECKING',
    balance: 100,
    currency: 'PEN',
    createdAt: '',
    updatedAt: '',
  },
];

const categories: Category[] = [
  {
    id: 'cat-income',
    userId: 'u1',
    name: 'Sueldo',
    type: 'INCOME',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-food',
    userId: 'u1',
    name: 'Comida',
    type: 'EXPENSE',
    createdAt: '',
    updatedAt: '',
  },
];

function makeIncome(overrides: Partial<RecurringIncome> = {}): RecurringIncome {
  return {
    id: 'ri-1',
    userId: 'u1',
    accountId: 'acc-1',
    categoryId: 'cat-income',
    name: 'Sueldo',
    amount: 1000,
    isEstimated: false,
    currency: 'USD',
    frequency: 'MONTHLY',
    customIntervalDays: null,
    nextDueDate: '2026-12-01',
    isActive: true,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function makeInput(
  overrides: Partial<RecurringIncomeInput> = {},
): RecurringIncomeInput {
  return {
    accountId: 'acc-1',
    categoryId: 'cat-income',
    name: 'Sueldo',
    amount: 1000,
    isEstimated: false,
    currency: 'USD',
    frequency: 'MONTHLY',
    customIntervalDays: null,
    nextDueDate: '2026-12-01',
    ...overrides,
  };
}

describe('RecurringIncomeService', () => {
  it('offers only INCOME categories in the picker (D7)', () => {
    const income = RecurringIncomeService.filterIncomeCategories(categories);

    expect(income.map((c) => c.id)).toEqual(['cat-income']);
  });

  it('labels the amount kind as Fijo or Estimado (D2)', () => {
    expect(RecurringIncomeService.getAmountKindLabel(false)).toBe('Fijo');
    expect(RecurringIncomeService.getAmountKindLabel(true)).toBe('Estimado');
  });

  it('formats each recurrence frequency in Spanish', () => {
    expect(RecurringIncomeService.getFrequencyLabel('WEEKLY')).toBe('/ semana');
    expect(RecurringIncomeService.getFrequencyLabel('BIWEEKLY')).toBe(
      '/ quincena',
    );
    expect(RecurringIncomeService.getFrequencyLabel('MONTHLY')).toBe('/ mes');
    expect(RecurringIncomeService.getFrequencyLabel('BIMONTHLY')).toBe(
      '/ 2 meses',
    );
    expect(RecurringIncomeService.getFrequencyLabel('QUARTERLY')).toBe(
      '/ 3 meses',
    );
    expect(RecurringIncomeService.getFrequencyLabel('SEMIANNUAL')).toBe(
      '/ 6 meses',
    );
    expect(RecurringIncomeService.getFrequencyLabel('YEARLY')).toBe('/ año');
    expect(RecurringIncomeService.getFrequencyLabel('CUSTOM', 45)).toBe(
      '/ 45 días',
    );
    expect(RecurringIncomeService.getFrequencyLabel('CUSTOM', null)).toBe(
      '/ personalizado',
    );
  });

  it('sorts rows by their calendar due date ascending', () => {
    const sorted = RecurringIncomeService.sortByNextDueDate([
      makeIncome({ id: 'b', nextDueDate: '2027-01-10' }),
      makeIncome({ id: 'a', nextDueDate: '2026-12-01' }),
      makeIncome({ id: 'c', nextDueDate: '2026-12-15T00:00:00.000Z' }),
    ]);

    expect(sorted.map((i) => i.id)).toEqual(['a', 'c', 'b']);
  });

  it('builds display items with converted amount only when the currency differs', () => {
    const items = RecurringIncomeService.buildDisplayItems({
      incomes: [
        makeIncome({
          id: 'usd',
          currency: 'USD',
          amount: 100,
          isEstimated: true,
        }),
        makeIncome({ id: 'pen', currency: 'PEN', amount: 150 }),
      ],
      accounts,
      categories,
      baseCurrency: 'PEN',
      convertFn: (amount, from) => (from === 'USD' ? amount * 3.5 : amount),
      timezone: 'UTC',
      currentDate: new Date('2026-11-30T12:00:00.000Z'),
    });

    expect(items).toHaveLength(2);
    expect(items[0].accountName).toBe('Cuenta Sueldo');
    expect(items[0].categoryName).toBe('Sueldo');
    expect(items[0].amountKindLabel).toBe('Estimado');
    expect(items[0].frequencyLabel).toBe('/ mes');
    expect(items[0].formattedAmount).toContain('100.00');
    expect(items[0].formattedConvertedAmount).toContain('350.00');
    expect(items[0].daysRemaining).toBe(1);
    expect(items[0].urgencyBadgeText).toBe('Vence mañana');
    expect(items[0].formattedDueDate).toContain('dic');

    expect(items[1].amountKindLabel).toBe('Fijo');
    expect(items[1].formattedConvertedAmount).toBeNull();
  });

  it('falls back to Cuenta when the account is missing', () => {
    const items = RecurringIncomeService.buildDisplayItems({
      incomes: [makeIncome({ accountId: 'missing' })],
      accounts,
      categories,
      baseCurrency: 'USD',
      convertFn: (amount) => amount,
      timezone: 'UTC',
      currentDate: new Date('2026-11-20T12:00:00.000Z'),
    });

    expect(items[0].accountName).toBe('Cuenta');
  });

  it('requires the received amount only when the account currency differs from the income currency', () => {
    expect(RecurringIncomeService.requiresReceivedAmount('USD', 'PEN')).toBe(
      true,
    );
    expect(RecurringIncomeService.requiresReceivedAmount('PEN', 'USD')).toBe(
      true,
    );
    expect(RecurringIncomeService.requiresReceivedAmount('PEN', 'PEN')).toBe(
      false,
    );
    expect(RecurringIncomeService.requiresReceivedAmount('usd', 'USD')).toBe(
      false,
    );
  });

  it('suggests the income amount converted to the account currency, rounded to 2 decimals', () => {
    const suggested = RecurringIncomeService.suggestReceivedAmount({
      amount: 33.33,
      incomeCurrency: 'USD',
      accountCurrency: 'PEN',
      convertFn: (amount, from, to) => {
        expect(from).toBe('USD');
        expect(to).toBe('PEN');
        return amount * 3.4;
      },
    });

    // 33.33 * 3.4 = 113.322 -> 113.32
    expect(suggested).toBe(113.32);
  });

  it('keeps the income amount untouched when both currencies match', () => {
    const suggested = RecurringIncomeService.suggestReceivedAmount({
      amount: 1000,
      incomeCurrency: 'PEN',
      accountCurrency: 'PEN',
      convertFn: () => {
        throw new Error('same currency must not convert');
      },
    });

    expect(suggested).toBe(1000);
  });

  it('blocks an empty or non-positive receipt in the account currency when currencies differ', () => {
    const params = { incomeCurrency: 'USD', accountCurrency: 'PEN' };

    expect(
      RecurringIncomeService.validateReceipt({ ...params, receivedAmount: 0 }),
    ).toEqual(['Ingresa el monto recibido en PEN']);
    expect(
      RecurringIncomeService.validateReceipt({
        ...params,
        receivedAmount: Number.NaN,
      }),
    ).toEqual(['Ingresa el monto recibido en PEN']);
    expect(
      RecurringIncomeService.validateReceipt({
        ...params,
        receivedAmount: 300,
      }),
    ).toEqual([]);
  });

  it('keeps the same-currency receipt message and rules unchanged', () => {
    const params = { incomeCurrency: 'PEN', accountCurrency: 'PEN' };

    expect(
      RecurringIncomeService.validateReceipt({ ...params, receivedAmount: 0 }),
    ).toEqual(['El monto recibido debe ser mayor a 0.']);
    expect(
      RecurringIncomeService.validateReceipt({
        ...params,
        receivedAmount: 1000,
      }),
    ).toEqual([]);
  });

  it('validates the required fields and the custom interval', () => {
    expect(RecurringIncomeService.validate(makeInput())).toEqual([]);

    expect(
      RecurringIncomeService.validate(makeInput({ name: '  ' })),
    ).toContain('El nombre del ingreso recurrente es requerido');
    expect(
      RecurringIncomeService.validate(makeInput({ accountId: '' })),
    ).toContain('Selecciona la cuenta de destino');
    expect(RecurringIncomeService.validate(makeInput({ amount: 0 }))).toContain(
      'El monto recurrente debe ser mayor a 0',
    );
    expect(
      RecurringIncomeService.validate(makeInput({ amount: Number.NaN })),
    ).toContain('El monto recurrente debe ser mayor a 0');
    expect(
      RecurringIncomeService.validate(
        makeInput({ frequency: 'CUSTOM', customIntervalDays: null }),
      ),
    ).toContain(
      'Ingresa los días de intervalo para la frecuencia personalizada',
    );
    expect(
      RecurringIncomeService.validate(
        makeInput({ customIntervalDays: 15, frequency: 'CUSTOM' }),
      ),
    ).toEqual([]);
    expect(
      RecurringIncomeService.validate(makeInput({ nextDueDate: '' })),
    ).toContain('Selecciona el próximo cobro');
  });

  it('pins the exact client receipt messages (criterion 7)', () => {
    expect(
      RecurringIncomeService.validateReceipt({
        incomeCurrency: 'USD',
        accountCurrency: 'PEN',
        receivedAmount: 0,
      }),
    ).toEqual(['Ingresa el monto recibido en PEN']);
    expect(
      RecurringIncomeService.validateReceipt({
        incomeCurrency: 'USD',
        accountCurrency: 'PEN',
        receivedAmount: -10,
      }),
    ).toEqual(['Ingresa el monto recibido en PEN']);
    expect(
      RecurringIncomeService.validateReceipt({
        incomeCurrency: 'USD',
        accountCurrency: 'pen',
        receivedAmount: Number.NaN,
      }),
    ).toEqual(['Ingresa el monto recibido en PEN']);
    expect(
      RecurringIncomeService.validateReceipt({
        incomeCurrency: 'PEN',
        accountCurrency: 'PEN',
        receivedAmount: 0,
      }),
    ).toEqual(['El monto recibido debe ser mayor a 0.']);
    expect(
      RecurringIncomeService.validateReceipt({
        incomeCurrency: 'PEN',
        accountCurrency: 'PEN',
        receivedAmount: -10,
      }),
    ).toEqual(['El monto recibido debe ser mayor a 0.']);
  });

  it('pins the exact required-field validation messages and order', () => {
    expect(
      RecurringIncomeService.validate(
        makeInput({
          name: '  ',
          accountId: '',
          amount: 0,
          frequency: 'CUSTOM',
          customIntervalDays: null,
          nextDueDate: '',
        }),
      ),
    ).toEqual([
      'El nombre del ingreso recurrente es requerido',
      'Selecciona la cuenta de destino',
      'El monto recurrente debe ser mayor a 0',
      'Ingresa los días de intervalo para la frecuencia personalizada',
      'Selecciona el próximo cobro',
    ]);
  });
});
