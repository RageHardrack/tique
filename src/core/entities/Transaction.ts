import type {
  TaxCategory,
  TaxDeductionType,
  TaxDocumentType,
  TaxPaymentConcept,
} from './Tax';

export type TransactionType =
  | 'INCOME'
  | 'EXPENSE'
  | 'TRANSFER'
  | 'REIMBURSEMENT';

export interface Transaction {
  id: string;
  userId: string;
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  recurringIncomeId?: string | null;
  settlementId?: string | null;
  amount: number;
  destinationAmount?: number | null;
  exchangeRate?: number | null;
  type: TransactionType;
  date: string;
  note?: string | null;
  taxCategory?: TaxCategory;
  taxDocumentType?: TaxDocumentType;
  taxDocumentNumber?: string | null;
  taxWithholdingAmount?: number | null;
  taxDeductionType?: TaxDeductionType;
  taxPaymentConcept?: TaxPaymentConcept | null;
  taxPaymentPeriod?: string | null;
  createdAt: string;
  updatedAt: string;
}
