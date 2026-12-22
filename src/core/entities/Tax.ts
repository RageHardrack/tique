export type TaxCategory =
  | 'NONE'
  | 'FOURTH_CATEGORY_INCOME'
  | 'FIFTH_CATEGORY_INCOME'
  | 'DEDUCTIBLE_EXPENSE_3UIT';

export type TaxDocumentType =
  'NONE' | 'RXH' | 'FACTURA' | 'BOLETA' | 'PAYROLL_SLIP' | 'OTHER';

export type TaxDeductionType =
  | 'NONE'
  | 'RESTAURANT_BAR'
  | 'HOTEL'
  | 'RENTAL'
  | 'PROFESSIONAL_SERVICE'
  | 'DOMESTIC_WORKER';

export type TaxPaymentConcept =
  'FOURTH_CATEGORY_ADVANCE' | 'ANNUAL_REGULARIZATION' | 'FINE' | 'OTHER';

export type TaxCalendarStatus = 'DECLARED' | 'PENDING' | 'NOT_REQUIRED';

export type TaxStatusBasis = 'RHE_RECORDED' | 'INCOME_BELOW_THRESHOLD';

export type TaxDueDateSource = 'SUNAT_TABLE' | 'GENERIC_DAY_20';

export interface TaxProfile {
  taxProfileEnabled: boolean;
  taxCountry: string;
  taxRuc?: string | null;
  taxPaymentCategoryId?: string | null;
}

export interface TaxBracket {
  bracketNumber: number;
  description: string;
  rate: number;
  uitRange: string;
  taxableAmount: number;
  taxAmount: number;
}

export interface TaxDeductibleItem {
  id: string;
  date: string;
  note?: string | null;
  documentType: TaxDocumentType;
  documentNumber?: string | null;
  deductionType: TaxDeductionType;
  originalAmount: number;
  deductionPercentage: number;
  deductibleAmount: number;
}

export interface YearEndForecast {
  asOf: string;
  fromDate: string;
  toDate: string;
  expectedFourthCategory: number;
  expectedFifthCategory: number;
  expectedFourthCategoryWithholdings: number;
  projected: {
    grossFourthCategory: number;
    grossFifthCategory: number;
    fourthCategoryWithholdings: number;
    fifthCategoryWithholdings: number;
    totalWithholdings: number;
    netTaxableIncome: number;
    totalCalculatedTax: number;
    estimatedTaxDue: number;
    status: 'PAYMENT_DUE' | 'REFUND_DUE' | 'ZERO';
  };
}

export interface TaxProjectionResult {
  year: number;
  uitValue: number;
  currency: string;

  // 4ta Categoría
  grossFourthCategory: number;
  fourthCategoryDeduction20: number;
  netFourthCategory: number;

  // 5ta Categoría
  grossFifthCategory: number;
  netFifthCategory: number;

  // Renta Total
  totalGrossIncome: number;
  totalNetWorkIncome: number;

  // Deducciones
  fixedDeduction7Uit: number;
  deductible3UitLimit: number;
  appliedDeductible3Uit: number;
  totalDeductions: number;

  // Base Imponible
  netTaxableIncome: number;

  // Tramos Progresivos
  brackets: TaxBracket[];
  totalCalculatedTax: number;

  // Retenciones
  fourthCategoryWithholdings: number;
  fifthCategoryWithholdings: number;
  totalWithholdings: number;

  // Saldo
  estimatedTaxDue: number;
  status: 'PAYMENT_DUE' | 'REFUND_DUE' | 'ZERO';

  // Estimación al cierre del año (solo para el ejercicio en curso)
  yearEndForecast?: YearEndForecast | null;
}

export interface TaxHistoryPayment {
  id: string;
  date: string;
  amountPen: number;
  note: string | null;
  concept: TaxPaymentConcept | null;
  period: string | null;
  assignedBy: 'PERIOD' | 'DATE';
}

export interface TaxHistoryMonth {
  period: string;
  fourthCategoryIncome: number;
  rheCount: number;
  withholdings: number;
  status: TaxCalendarStatus;
  statusBasis: TaxStatusBasis | null;
  dueDate: string;
  dueDateSource: TaxDueDateSource;
  dueDatePassed: boolean;
  advanceTax: number;
  cashPaymentDue: number;
  payments: TaxHistoryPayment[];
  paymentsTotal: number;
}

export interface UpcomingDueDate {
  period: string;
  dueDate: string;
  dueDateSource: TaxDueDateSource;
  status: TaxCalendarStatus;
  statusBasis: TaxStatusBasis | null;
  daysUntil: number;
}

export interface TaxHistoryResult {
  fiscalYear: number;
  rucLastDigit: number | null;
  dueDateSource: TaxDueDateSource;
  paymentCategoryId: string | null;
  months: TaxHistoryMonth[];
  annualPayments: TaxHistoryPayment[];
  upcomingDueDates: UpcomingDueDate[];
}
