import { SharedBalanceService } from '../../../core/services/SharedBalanceService';
import type { CounterpartyBalance } from '../../../core/services/SharedBalanceService';
import type {
  HouseholdMember,
  SharedBillTemplate,
  SplitFormState,
  SplitMethod,
} from '../../../core/entities/SharedExpense';

export type ConvertFn = (
  amount: number,
  fromCurrency: string,
  toCurrency: string,
) => number;

export interface BalanceLine {
  key: string;
  text: string;
}

/** Display rows for the client-mirrored balances, labelled in the viewer base. */
export function buildBalanceLines(
  balances: CounterpartyBalance[],
  baseCurrency: string,
): BalanceLine[] {
  const lines: BalanceLine[] = [];

  for (const row of balances) {
    if (row.theyOweYouBase > 0) {
      lines.push({
        key: `${row.householdId}-${row.currency}-${row.counterpartyUserId}-they`,
        text: SharedBalanceService.label({
          ...row,
          currency: baseCurrency,
          theyOweYou: row.theyOweYouBase,
          youOweThem: 0,
        }),
      });
    }
    if (row.youOweThemBase > 0) {
      lines.push({
        key: `${row.householdId}-${row.currency}-${row.counterpartyUserId}-you`,
        text: SharedBalanceService.label({
          ...row,
          currency: baseCurrency,
          theyOweYou: 0,
          youOweThem: row.youOweThemBase,
        }),
      });
    }
  }

  return lines;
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
