import { RecurrenceExpander } from './RecurrenceExpander';
import { SplitCalculator } from './SplitCalculator';
import type { SupportedCurrency } from '../entities/Account';
import type {
  SharedBill,
  SharedBillTemplate,
} from '../entities/SharedExpense';

export interface SharedProjectionParams {
  year: number;
  month: number;
  timezone?: string | null;
  baseCurrency: SupportedCurrency;
  convertFn: (amount: number, from: string, to: SupportedCurrency) => number;
  templates: SharedBillTemplate[];
  bills: SharedBill[];
  userId: string;
}

export interface SharedProjectionLine {
  templateId: string;
  dayKey: string; // YYYY-MM-DD from RecurrenceExpander
  label: string;
  currency: string;
  estimatedTotal: number;
  myShare: number; // in template currency, from SplitCalculator
  myShareBase: number; // converted to baseCurrency
  confirmed: boolean; // a SharedBill exists for this template+period
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Client-side recurrence projection of shared bill templates (D3). Estimates
 * are live in the client: a confirmed SharedBill exists only when someone
 * confirms a period with the real amount. Pure TypeScript, no Vue, no store.
 */
export interface SharedProjectionResult {
  lines: SharedProjectionLine[];
  estimatedTotalBase: number;
  realTotalBase: number;
}

export class SharedExpenseProjectionService {
  static project(params: SharedProjectionParams): SharedProjectionResult {
    const {
      year,
      month,
      timezone,
      baseCurrency,
      convertFn,
      templates,
      bills,
      userId,
    } = params;
    const lines: SharedProjectionLine[] = [];
    let estimatedTotalBase = 0;
    let realTotalBase = 0;

    for (const template of templates) {
      const days = RecurrenceExpander.expandInMonth(
        template,
        year,
        month,
        timezone,
      );
      if (days.length === 0) continue;

      const amount = template.estimatedAmount;
      const currency = template.currency || 'USD';
      const myShare = this.myShare(template, amount, userId);
      const estimatedBase = convertFn(amount, currency, baseCurrency);
      const myShareBase = round2(convertFn(myShare, currency, baseCurrency));

      for (const dayKey of days) {
        const periodKey = dayKey.slice(0, 7);
        const matchingBill =
          bills.find(
            (bill) =>
              bill.templateId === template.id &&
              bill.periodKey === periodKey &&
              bill.status !== 'VOID',
          ) ?? null;
        const confirmed = matchingBill !== null;

        estimatedTotalBase = round2(estimatedTotalBase + estimatedBase);
        if (confirmed && matchingBill) {
          realTotalBase = round2(
            realTotalBase +
              convertFn(
                matchingBill.amount,
                matchingBill.currency || currency,
                baseCurrency,
              ),
          );
        } else {
          realTotalBase = round2(realTotalBase + estimatedBase);
        }

        lines.push({
          templateId: template.id,
          dayKey,
          label: template.name,
          currency,
          estimatedTotal: amount,
          myShare,
          myShareBase,
          confirmed,
        });
      }
    }

    return {
      lines,
      estimatedTotalBase: round2(estimatedTotalBase),
      realTotalBase: round2(realTotalBase),
    };
  }

  private static myShare(
    template: SharedBillTemplate,
    amount: number,
    userId: string,
  ): number {
    const isParticipant = (template.participants ?? []).some(
      (participant) => participant.userId === userId,
    );
    if (!isParticipant) return 0;

    const shares = SplitCalculator.calculate({
      method: template.splitMethod,
      total: amount,
      payerUserId: template.payerUserId,
      participants: template.participants,
    });

    return shares.find((share) => share.userId === userId)?.amount ?? 0;
  }
}
