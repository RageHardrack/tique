import type { RecurrenceFrequency } from './Subscription';

export type RecurringIncomeTaxCategory =
  'NONE' | 'FOURTH_CATEGORY_INCOME' | 'FIFTH_CATEGORY_INCOME';

/**
 * Recurring income is its own entity (D1): it mirrors `Subscription` with the
 * amount kind flag (D2) and links the receipts it creates (D5).
 */
export interface RecurringIncome {
  id: string;
  userId: string;
  accountId: string;
  categoryId?: string | null;
  name: string;
  amount: number;
  isEstimated: boolean;
  currency: string;
  frequency: RecurrenceFrequency;
  customIntervalDays?: number | null;
  nextDueDate: string;
  isActive: boolean;
  taxCategory?: RecurringIncomeTaxCategory;
  createdAt: string;
  updatedAt: string;
}

/** The fields the API accepts on `POST /recurring-incomes` and `PUT`. */
export interface RecurringIncomeInput {
  accountId: string;
  categoryId?: string | null;
  name: string;
  amount: number;
  isEstimated: boolean;
  currency: string;
  frequency: RecurrenceFrequency;
  customIntervalDays?: number | null;
  nextDueDate: string;
  taxCategory?: RecurringIncomeTaxCategory;
}

/** `ReceiveDto`: FX is resolved server-side, so no destination amount here. */
export interface ReceiveRecurringIncomeInput {
  receiptDate?: string;
  receivedAmount?: number;
  exchangeRate?: number;
  accountId?: string;
  note?: string;
  taxWithholdingAmount?: number;
  taxDocumentNumber?: string;
}

export interface ReceiveRecurringIncomeResult {
  transactionId: string;
  recurringIncome: RecurringIncome;
}

export interface ApplyTaxCategoryResult {
  updated: number;
}
