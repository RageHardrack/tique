import { CurrencyFormatter } from './CurrencyFormatter';
import type { SupportedCurrency } from '../entities/Account';
import type {
  Household,
  HouseholdMember,
  SharedBill,
  SharedBillShare,
  Settlement,
} from '../entities/SharedExpense';

export interface SharedBalanceParams {
  userId: string;
  baseCurrency: SupportedCurrency;
  convertFn: (amount: number, from: string, to: SupportedCurrency) => number;
  households: Household[];
  bills: SharedBill[];
  shares: SharedBillShare[];
  settlements: Settlement[];
  members: HouseholdMember[];
}

export interface CounterpartyBalance {
  householdId: string;
  counterpartyUserId: string;
  counterpartyName: string;
  currency: string;
  theyOweYou: number; // in `currency`
  youOweThem: number; // in `currency`
  theyOweYouBase: number;
  youOweThemBase: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Client mirror of the server's per-household balances (AC32–AC33, D16). Only
 * CONFIRMED settlements reduce a share; PENDING/REJECTED are ignored, VOID
 * bills are ignored, and rows are grouped per household, counterparty and bill
 * currency with no cross-currency or cross-household netting. Pure TypeScript.
 */
export class SharedBalanceService {
  static compute(params: SharedBalanceParams): CounterpartyBalance[] {
    const {
      userId,
      baseCurrency,
      convertFn,
      households,
      bills,
      shares,
      settlements,
      members,
    } = params;

    const allowedHouseholds = new Set(households.map((row) => row.id));
    const activeBills = bills.filter(
      (bill) =>
        bill.status !== 'VOID' &&
        (allowedHouseholds.size === 0 ||
          allowedHouseholds.has(bill.householdId)),
    );
    const shareRows =
      shares.length > 0
        ? shares
        : activeBills.flatMap((bill) => bill.shares ?? []);
    const settlementRows =
      settlements.length > 0
        ? settlements
        : activeBills.flatMap((bill) => bill.settlements ?? []);

    const confirmedByShare = new Map<string, number>();
    for (const settlement of settlementRows) {
      if (settlement.status !== 'CONFIRMED') continue;
      confirmedByShare.set(
        settlement.shareId,
        round2(
          (confirmedByShare.get(settlement.shareId) ?? 0) + settlement.amount,
        ),
      );
    }

    const names = new Map<string, string>();
    for (const member of members) {
      names.set(member.id, member.name || member.email || member.id);
    }

    const balances = new Map<string, CounterpartyBalance>();
    const add = (
      householdId: string,
      currency: string,
      counterpartyUserId: string,
      field: 'theyOweYou' | 'youOweThem',
      amount: number,
    ): void => {
      const key = `${householdId}\u0000${currency}\u0000${counterpartyUserId}`;
      const existing = balances.get(key) ?? {
        householdId,
        counterpartyUserId,
        counterpartyName:
          names.get(counterpartyUserId) || counterpartyUserId,
        currency,
        theyOweYou: 0,
        youOweThem: 0,
        theyOweYouBase: 0,
        youOweThemBase: 0,
      };
      existing[field] = round2(existing[field] + amount);
      existing.theyOweYouBase = round2(
        convertFn(existing.theyOweYou, currency, baseCurrency),
      );
      existing.youOweThemBase = round2(
        convertFn(existing.youOweThem, currency, baseCurrency),
      );
      balances.set(key, existing);
    };

    for (const bill of activeBills) {
      const billShares = shareRows.filter(
        (share) => share.billId === bill.id,
      );
      if (bill.payerUserId === userId) {
        for (const share of billShares) {
          if (share.userId === userId) continue;
          const settled = Math.max(
            share.amountSettled ?? 0,
            confirmedByShare.get(share.id) ?? 0,
          );
          const remaining = round2(share.amount - settled);
          if (remaining > 0) {
            add(
              bill.householdId,
              bill.currency,
              share.userId,
              'theyOweYou',
              remaining,
            );
          }
        }
      } else {
        for (const share of billShares) {
          if (share.userId !== userId) continue;
          const settled = Math.max(
            share.amountSettled ?? 0,
            confirmedByShare.get(share.id) ?? 0,
          );
          const remaining = round2(share.amount - settled);
          if (remaining > 0) {
            add(
              bill.householdId,
              bill.currency,
              bill.payerUserId,
              'youOweThem',
              remaining,
            );
          }
        }
      }
    }

    return [...balances.values()].sort(
      (left, right) =>
        left.householdId.localeCompare(right.householdId) ||
        left.currency.localeCompare(right.currency) ||
        left.counterpartyUserId.localeCompare(right.counterpartyUserId),
    );
  }

  static label(balance: CounterpartyBalance, locale?: string): string {
    void locale;
    const name = balance.counterpartyName || balance.counterpartyUserId;
    if (balance.theyOweYou > 0) {
      return `${name} te debe ${CurrencyFormatter.format(
        balance.theyOweYou,
        balance.currency,
      )}`;
    }
    if (balance.youOweThem > 0) {
      return `Le debes ${CurrencyFormatter.format(
        balance.youOweThem,
        balance.currency,
      )} a ${name}`;
    }
    return '';
  }
}
