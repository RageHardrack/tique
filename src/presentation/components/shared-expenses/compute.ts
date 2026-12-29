import type {
  HouseholdBalance,
  HouseholdMember,
  SharedBill,
  SharedBillTemplate,
  SplitFormState,
  SplitMethod,
} from '../../../core/entities/SharedExpense';
import { CurrencyFormatter } from '../../../core/services/CurrencyFormatter';

export type ConvertFn = (
  amount: number,
  fromCurrency: string,
  toCurrency: string,
) => number;

export interface BalanceLine {
  key: string;
  text: string;
}

/** Display rows for the API per-currency balances, converted to the viewer base. */
export function buildBalanceLines(
  balances: HouseholdBalance[],
  baseCurrency: string,
  convertFn: ConvertFn,
): BalanceLine[] {
  const lines: BalanceLine[] = [];

  for (const row of balances) {
    const name = row.counterpartyName || row.counterpartyUserId;
    if (row.theyOwe > 0) {
      const converted = convertFn(row.theyOwe, row.currency, baseCurrency);
      lines.push({
        key: `${row.currency}-${row.counterpartyUserId}-they`,
        text: `${name} te debe ${CurrencyFormatter.format(converted, baseCurrency)}`,
      });
    }
    if (row.youOwe > 0) {
      const converted = convertFn(row.youOwe, row.currency, baseCurrency);
      lines.push({
        key: `${row.currency}-${row.counterpartyUserId}-you`,
        text: `Le debes ${CurrencyFormatter.format(converted, baseCurrency)} a ${name}`,
      });
    }
  }

  return lines;
}

export function computeEstimatedTotal(
  templates: SharedBillTemplate[],
  baseCurrency: string,
  convertFn: ConvertFn,
): number {
  return templates
    .filter((template) => template.isActive)
    .reduce(
      (sum, template) =>
        sum + convertFn(template.estimatedAmount, template.currency, baseCurrency),
      0,
    );
}

export function computeRealTotal(
  bills: SharedBill[],
  baseCurrency: string,
  convertFn: ConvertFn,
): number {
  return bills
    .filter((bill) => bill.status !== 'VOID')
    .reduce(
      (sum, bill) => sum + convertFn(bill.amount, bill.currency, baseCurrency),
      0,
    );
}

export function memberName(
  members: Array<{ id: string; name: string | null; email: string }>,
  userId: string,
): string {
  const member = members.find((row) => row.id === userId);
  return member?.name || member?.email || userId;
}

function activeMembers(members: HouseholdMember[]): HouseholdMember[] {
  return members.filter((member) => member.status !== 'REMOVED');
}

/** Builds a split form state from the active household members. */
export function buildSplitState(
  members: HouseholdMember[],
  currentUserId: string,
  overrides: {
    method?: SplitMethod;
    payerUserId?: string;
    participants?: Array<{ userId: string; splitValue?: number | null }>;
  } = {},
): SplitFormState {
  const active = activeMembers(members);
  const payerUserId =
    overrides.payerUserId || currentUserId || active[0]?.id || '';

  if (overrides.participants) {
    const byUser = new Map(
      overrides.participants.map((participant) => [
        participant.userId,
        participant,
      ]),
    );
    return {
      method: overrides.method ?? 'EQUAL',
      payerUserId,
      participants: active.map((member) => {
        const participant = byUser.get(member.id);
        return {
          userId: member.id,
          selected: !!participant,
          splitValue: participant?.splitValue ?? null,
        };
      }),
    };
  }

  return {
    method: overrides.method ?? 'EQUAL',
    payerUserId,
    participants: active.map((member) => ({
      userId: member.id,
      selected: true,
      splitValue: null,
    })),
  };
}

export function splitStateFromTemplate(
  template: SharedBillTemplate,
  members: HouseholdMember[],
): SplitFormState {
  return buildSplitState(members, template.payerUserId, {
    method: template.splitMethod,
    payerUserId: template.payerUserId,
    participants: template.participants,
  });
}
