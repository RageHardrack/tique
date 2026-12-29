import { CurrencyFormatter } from './CurrencyFormatter';
import { ReminderService, type ReminderUrgency } from './ReminderService';
import { ZonedCalendar } from './ZonedCalendar';
import type {
  HouseholdInvitation,
  SharedBill,
  SharedBillShare,
  SharedBillTemplate,
  Settlement,
} from '../entities/SharedExpense';

export type SharedReminderKind =
  | 'INVITATION'
  | 'SHARE_DUE'
  | 'SETTLEMENT_PENDING';

export interface SharedReminder {
  key: string;
  kind: SharedReminderKind;
  title: string;
  body: string;
  urgency: ReminderUrgency;
}

export interface SharedReminderParams {
  receivedInvitations: HouseholdInvitation[];
  bills: SharedBill[];
  settlements?: Settlement[];
  shares?: SharedBillShare[];
  templates: SharedBillTemplate[];
  userId: string;
  currentDate?: Date;
  timezone?: string | null;
  thresholdDays?: number;
}

const PERIOD_KEY_PATTERN = /^\d{4}-\d{2}$/;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * In-app only shared expense reminders (D12, AC41). Reuses the subscription
 * reminder urgency scale; never requests browser Notification permission and
 * never triggers an email/push transport.
 */
export class SharedReminderService {
  static build(params: SharedReminderParams): SharedReminder[] {
    const {
      receivedInvitations,
      bills,
      settlements,
      shares,
      templates,
      userId,
      currentDate = new Date(),
      timezone,
      thresholdDays = 3,
    } = params;

    const reminders: SharedReminder[] = [];

    if (receivedInvitations.length > 0) {
      reminders.push({
        key: 'shared-invitations',
        kind: 'INVITATION',
        title: 'Tienes invitaciones pendientes',
        body: 'Revisa las invitaciones de hogar que recibiste.',
        urgency: ReminderService.evaluateUrgency(0),
      });
    }

    const activeBills = bills.filter((bill) => bill.status !== 'VOID');
    const billShares =
      shares && shares.length > 0
        ? shares
        : activeBills.flatMap((bill) => bill.shares ?? []);
    const settlementRows =
      settlements && settlements.length > 0
        ? settlements
        : activeBills.flatMap((bill) => bill.settlements ?? []);
    const currentMonthKey = ZonedCalendar.monthKey(currentDate, timezone).key;

    for (const bill of activeBills) {
      if (bill.status !== 'OPEN' && bill.status !== 'PARTIAL') continue;
      const myShare = billShares.find(
        (share) => share.billId === bill.id && share.userId === userId,
      );
      if (!myShare) continue;
      const remaining = round2(myShare.amount - (myShare.amountSettled ?? 0));
      if (remaining <= 0) continue;

      const template = bill.templateId
        ? templates.find((row) => row.id === bill.templateId) ?? null
        : null;

      let due = false;
      let daysRemaining = 0;
      if (template) {
        daysRemaining = ReminderService.calculateDaysRemaining(
          template.nextDueDate,
          currentDate,
          timezone,
        );
        if (daysRemaining <= thresholdDays) due = true;
      }
      if (
        !due &&
        bill.periodKey &&
        PERIOD_KEY_PATTERN.test(bill.periodKey) &&
        bill.periodKey <= currentMonthKey
      ) {
        due = true;
        daysRemaining = bill.periodKey === currentMonthKey ? 0 : -1;
      }
      if (!due) continue;

      reminders.push({
        key: `shared-share-${bill.id}-${myShare.id}`,
        kind: 'SHARE_DUE',
        title: 'Tienes gastos compartidos por pagar',
        body: `${bill.name} · ${CurrencyFormatter.format(
          remaining,
          bill.currency,
        )}`,
        urgency: ReminderService.evaluateUrgency(daysRemaining),
      });
    }

    const billsById = new Map(activeBills.map((bill) => [bill.id, bill]));
    for (const settlement of settlementRows) {
      if (settlement.status !== 'PENDING') continue;
      if (settlement.creditorUserId !== userId) continue;
      const bill = billsById.get(settlement.billId);
      if (bill && bill.status === 'VOID') continue;
      reminders.push({
        key: `shared-settlement-${settlement.id}`,
        kind: 'SETTLEMENT_PENDING',
        title: 'Pagos por confirmar',
        body: `Pago de ${CurrencyFormatter.format(
          settlement.amount,
          settlement.currency,
        )} pendiente de confirmación.`,
        urgency: ReminderService.evaluateUrgency(0),
      });
    }

    return reminders;
  }

  static getSharedReminders(params: SharedReminderParams): SharedReminder[] {
    return this.build(params);
  }
}
