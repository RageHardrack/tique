import { describe, expect, it } from 'vitest';

import { CurrencyConverter } from './CurrencyConverter';
import { CurrencyFormatter } from './CurrencyFormatter';
import { SharedBalanceService } from './SharedBalanceService';
import type {
  Household,
  HouseholdMember,
  SharedBill,
  SharedBillShare,
  Settlement,
} from '../entities/SharedExpense';
import type { SupportedCurrency } from '../entities/Account';

const household: Household = {
  id: 'h-1',
  name: 'Casa',
  role: 'OWNER',
  memberCount: 2,
  createdAt: '',
};

const members: HouseholdMember[] = [
  { id: 'u1', name: 'Daniel', email: 'daniel@example.com', role: 'OWNER' },
  { id: 'u2', name: 'Mamá', email: 'mama@example.com', role: 'MEMBER' },
];

function share(
  overrides: Partial<SharedBillShare> = {},
): SharedBillShare {
  return {
    id: 'sh-u2',
    billId: 'b-1',
    userId: 'u2',
    amount: 100,
    amountSettled: 0,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function bill(overrides: Partial<SharedBill> = {}): SharedBill {
  return {
    id: 'b-1',
    householdId: 'h-1',
    templateId: null,
    createdById: 'u1',
    payerUserId: 'u1',
    name: 'Cena',
    amount: 100,
    currency: 'USD',
    splitMethod: 'EQUAL',
    periodKey: null,
    status: 'OPEN',
    createdAt: '',
    updatedAt: '',
    shares: [share()],
    settlements: [],
    ...overrides,
  };
}

function settlement(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: 's-1',
    billId: 'b-1',
    shareId: 'sh-u2',
    debtorUserId: 'u2',
    creditorUserId: 'u1',
    amount: 20,
    currency: 'USD',
    status: 'CONFIRMED',
    markedAt: '',
    markedByUserId: 'u2',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

const convertFn = (
  amount: number,
  from: string,
  to: SupportedCurrency,
): number => CurrencyConverter.convert(amount, from, to);

describe('SharedBalanceService (AC32, AC33, D16)', () => {
  it('reduces a share only by CONFIRMED settlements and ignores PENDING/REJECTED', () => {
    const result = SharedBalanceService.compute({
      userId: 'u1',
      baseCurrency: 'USD',
      convertFn,
      households: [household],
      bills: [bill()],
      shares: [share()],
      settlements: [
        settlement({ id: 's-confirmed', amount: 20, status: 'CONFIRMED' }),
        settlement({ id: 's-pending', amount: 30, status: 'PENDING' }),
        settlement({ id: 's-rejected', amount: 10, status: 'REJECTED' }),
      ],
      members,
    });

    expect(result).toHaveLength(1);
    expect(result[0].counterpartyUserId).toBe('u2');
    expect(result[0].theyOweYou).toBe(80);
    expect(result[0].youOweThem).toBe(0);
  });

  it('mirrors the debtor side as youOweThem after confirmed settlements', () => {
    const result = SharedBalanceService.compute({
      userId: 'u2',
      baseCurrency: 'USD',
      convertFn,
      households: [household],
      bills: [bill()],
      shares: [share()],
      settlements: [
        settlement({ id: 's-pending', amount: 30, status: 'PENDING' }),
      ],
      members,
    });

    expect(result).toHaveLength(1);
    expect(result[0].counterpartyUserId).toBe('u1');
    expect(result[0].counterpartyName).toBe('Daniel');
    expect(result[0].youOweThem).toBe(100);
    expect(result[0].theyOweYou).toBe(0);
  });

  it('ignores VOID bills completely', () => {
    const result = SharedBalanceService.compute({
      userId: 'u1',
      baseCurrency: 'USD',
      convertFn,
      households: [household],
      bills: [bill({ status: 'VOID' })],
      shares: [share()],
      settlements: [],
      members,
    });
    expect(result).toEqual([]);
  });

  it('groups per household, counterparty and bill currency without cross-currency netting', () => {
    const usdBill = bill({ id: 'b-usd', currency: 'USD' });
    const penBill = bill({ id: 'b-pen', currency: 'PEN' });
    const otherHousehold: Household = {
      ...household,
      id: 'h-2',
      name: 'Oficina',
    };
    const h2Bill = bill({ id: 'b-h2', householdId: 'h-2', currency: 'USD' });

    const result = SharedBalanceService.compute({
      userId: 'u1',
      baseCurrency: 'PEN',
      convertFn,
      households: [household, otherHousehold],
      bills: [usdBill, penBill, h2Bill],
      shares: [
        share({ id: 'sh-usd', billId: 'b-usd', amount: 40 }),
        share({ id: 'sh-pen', billId: 'b-pen', amount: 100 }),
        share({ id: 'sh-h2', billId: 'b-h2', amount: 20 }),
      ],
      settlements: [],
      members,
    });

    const h1Usd = result.find(
      (row) => row.householdId === 'h-1' && row.currency === 'USD',
    );
    const h1Pen = result.find(
      (row) => row.householdId === 'h-1' && row.currency === 'PEN',
    );
    const h2Usd = result.find((row) => row.householdId === 'h-2');

    expect(h1Usd?.theyOweYou).toBe(40);
    expect(h1Usd?.theyOweYouBase).toBe(150);
    expect(h1Pen?.theyOweYou).toBe(100);
    expect(h1Pen?.theyOweYouBase).toBe(100);
    expect(h2Usd?.theyOweYou).toBe(20);
    expect(h2Usd?.theyOweYouBase).toBe(75);
    expect(result).toHaveLength(3);
  });

  it('labels a balance in Spanish through CurrencyFormatter', () => {
    const result = SharedBalanceService.compute({
      userId: 'u1',
      baseCurrency: 'USD',
      convertFn,
      households: [household],
      bills: [bill()],
      shares: [share()],
      settlements: [settlement({ amount: 20 })],
      members,
    });

    expect(SharedBalanceService.label(result[0])).toBe(
      `Mamá te debe ${CurrencyFormatter.format(80, 'USD')}`,
    );

    const debtor = SharedBalanceService.compute({
      userId: 'u2',
      baseCurrency: 'USD',
      convertFn,
      households: [household],
      bills: [bill()],
      shares: [share()],
      settlements: [settlement({ amount: 20 })],
      members,
    });
    expect(SharedBalanceService.label(debtor[0])).toBe(
      `Le debes ${CurrencyFormatter.format(80, 'USD')} a Daniel`,
    );
  });
});
