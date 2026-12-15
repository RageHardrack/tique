import { DateFormatter } from './DateFormatter';
import type { Category } from '../entities/Category';
import { CurrencyFormatter } from './CurrencyFormatter';
import type { RecurrenceFrequency } from '../entities/Subscription';
import type { Account, SupportedCurrency } from '../entities/Account';
import { ReminderService, type ReminderUrgency } from './ReminderService';
import type {
  RecurringIncome,
  RecurringIncomeInput,
} from '../entities/RecurringIncome';

export type RecurringIncomeAmountKind = 'Fijo' | 'Estimado';

export interface RecurringIncomeDisplayItem {
  income: RecurringIncome;
  accountName: string;
  categoryName?: string;
  categoryIcon: string;
  categoryColor: string;
  formattedAmount: string;
  formattedConvertedAmount: string | null;
  formattedDueDate: string;
  daysRemaining: number;
  urgencyStatus: ReminderUrgency;
  urgencyBadgeText: string;
  amountKindLabel: RecurringIncomeAmountKind;
  frequencyLabel: string;
}

export interface ReceiptSuggestionParams {
  amount: number;
  incomeCurrency: string;
  accountCurrency: string;
  convertFn: (amount: number, from: string, to: SupportedCurrency) => number;
}

export interface ReceiptValidationParams {
  receivedAmount: number;
  incomeCurrency: string;
  accountCurrency: string;
}

export interface RecurringIncomeDisplayParams {
  incomes: RecurringIncome[];
  accounts: Account[];
  categories: Category[];
  baseCurrency: SupportedCurrency;
  convertFn: (amount: number, from: string, to: SupportedCurrency) => number;
  timezone?: string | null;
  currentDate?: Date;
}

export class RecurringIncomeService {
  /** D7: the picker only offers `Category.type = 'INCOME'` categories. */
  static filterIncomeCategories(categories: Category[]): Category[] {
    return categories.filter((category) => category.type === 'INCOME');
  }

  /** D2: fixed or estimated, never an inferred average. */
  static getAmountKindLabel(isEstimated: boolean): RecurringIncomeAmountKind {
    return isEstimated ? 'Estimado' : 'Fijo';
  }

  static getFrequencyLabel(
    frequency: RecurrenceFrequency,
    customDays?: number | null,
  ): string {
    switch (frequency) {
      case 'WEEKLY':
        return '/ semana';
      case 'BIWEEKLY':
        return '/ quincena';
      case 'MONTHLY':
        return '/ mes';
      case 'BIMONTHLY':
        return '/ 2 meses';
      case 'QUARTERLY':
        return '/ 3 meses';
      case 'SEMIANNUAL':
        return '/ 6 meses';
      case 'YEARLY':
        return '/ año';
      case 'CUSTOM':
        return customDays ? `/ ${customDays} días` : '/ personalizado';
      default:
        return '/ mes';
    }
  }

  /** Orders rows by their calendar due date, the order the API returns. */
  static sortByNextDueDate(incomes: RecurringIncome[]): RecurringIncome[] {
    return [...incomes].sort((a, b) =>
      DateFormatter.format(a.nextDueDate, 'YYYY-MM-DD').localeCompare(
        DateFormatter.format(b.nextDueDate, 'YYYY-MM-DD'),
      ),
    );
  }

  static validate(input: RecurringIncomeInput): string[] {
    const issues: string[] = [];

    if (!input.name.trim()) {
      issues.push('El nombre del ingreso recurrente es requerido');
    }
    if (!input.accountId) {
      issues.push('Selecciona la cuenta de destino');
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      issues.push('El monto recurrente debe ser mayor a 0');
    }
    if (
      input.frequency === 'CUSTOM' &&
      (!input.customIntervalDays || input.customIntervalDays <= 0)
    ) {
      issues.push(
        'Ingresa los días de intervalo para la frecuencia personalizada',
      );
    }
    if (!input.nextDueDate) {
      issues.push('Selecciona el próximo cobro');
    }

    return issues;
  }

  /**
   * Guilliman requires `receivedAmount` (in the receiving account's currency)
   * whenever the income's currency differs from that account's currency.
   */
  static requiresReceivedAmount(
    incomeCurrency: string,
    accountCurrency: string,
  ): boolean {
    return incomeCurrency.toUpperCase() !== accountCurrency.toUpperCase();
  }

  /**
   * Editable prefill for the receipt amount: the income amount converted to
   * the account currency and rounded to 2 decimals, untouched when equal.
   */
  static suggestReceivedAmount(params: ReceiptSuggestionParams): number {
    const { amount, incomeCurrency, accountCurrency, convertFn } = params;

    if (!this.requiresReceivedAmount(incomeCurrency, accountCurrency)) {
      return amount;
    }

    const converted = convertFn(
      amount,
      incomeCurrency,
      accountCurrency.toUpperCase() as SupportedCurrency,
    );
    return Math.round(converted * 100) / 100;
  }

  static validateReceipt(params: ReceiptValidationParams): string[] {
    const { receivedAmount, incomeCurrency, accountCurrency } = params;
    const isValid = Number.isFinite(receivedAmount) && receivedAmount > 0;

    if (this.requiresReceivedAmount(incomeCurrency, accountCurrency)) {
      return isValid
        ? []
        : [`Ingresa el monto recibido en ${accountCurrency.toUpperCase()}`];
    }

    return isValid ? [] : ['El monto recibido debe ser mayor a 0.'];
  }

  static buildDisplayItems(
    params: RecurringIncomeDisplayParams,
  ): RecurringIncomeDisplayItem[] {
    const {
      incomes,
      accounts,
      categories,
      baseCurrency,
      convertFn,
      timezone = null,
      currentDate = new Date(),
    } = params;

    const accountsMap: Record<string, string> = {};
    accounts.forEach((account) => {
      accountsMap[account.id] = account.name;
    });

    const categoriesMap: Record<string, Category> = {};
    categories.forEach((category) => {
      categoriesMap[category.id] = category;
    });

    return incomes.map((income) => {
      const category = income.categoryId
        ? categoriesMap[income.categoryId]
        : undefined;
      const daysRemaining = ReminderService.calculateDaysRemaining(
        income.nextDueDate,
        currentDate,
        timezone,
      );
      const urgencyStatus = ReminderService.evaluateUrgency(daysRemaining);
      const urgencyBadgeText = ReminderService.getUrgencyBadgeText(
        daysRemaining,
        urgencyStatus,
      );
      const formattedConvertedAmount =
        income.currency !== baseCurrency
          ? CurrencyFormatter.format(
              convertFn(income.amount, income.currency, baseCurrency),
              baseCurrency,
            )
          : null;

      return {
        income,
        accountName: accountsMap[income.accountId] || 'Cuenta',
        categoryName: category?.name,
        categoryIcon: category?.icon || 'i-heroicons-banknotes',
        categoryColor: category?.color || '#10b981',
        formattedAmount: CurrencyFormatter.format(
          income.amount,
          income.currency,
        ),
        formattedConvertedAmount,
        formattedDueDate: DateFormatter.format(income.nextDueDate, 'D MMM'),
        daysRemaining,
        urgencyStatus,
        urgencyBadgeText,
        amountKindLabel: this.getAmountKindLabel(income.isEstimated),
        frequencyLabel: this.getFrequencyLabel(
          income.frequency,
          income.customIntervalDays,
        ),
      };
    });
  }
}
