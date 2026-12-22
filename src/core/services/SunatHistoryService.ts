import type { Category } from '../entities/Category';
import type { Transaction } from '../entities/Transaction';
import { LIMA_TIME_ZONE, ZonedCalendar } from './ZonedCalendar';
import type { RecurringIncomeTaxCategory } from '../entities/RecurringIncome';
import type {
  TaxCalendarStatus,
  TaxHistoryPayment,
  TaxPaymentConcept,
} from '../entities/Tax';

const STATUS_LABELS: Record<TaxCalendarStatus, string> = {
  DECLARED: 'Declarado',
  PENDING: 'Pendiente',
  NOT_REQUIRED: 'No requerido',
};

const CONCEPT_LABELS: Record<TaxPaymentConcept, string> = {
  FOURTH_CATEGORY_ADVANCE: 'Pago a cuenta 4ta',
  ANNUAL_REGULARIZATION: 'Regularización anual 709',
  FINE: 'Multa',
  OTHER: 'Otro',
};

const MONTH_PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const YEAR_PERIOD_PATTERN = /^\d{4}$/;

export interface LinkedReceiptsCountParams {
  transactions: Transaction[];
  recurringIncomeId: string;
  year: number;
  timezone?: string | null;
}

export interface CategoryTreeParams {
  categoryId: string | null | undefined;
  rootCategoryId: string | null | undefined;
  categories: Category[];
}

/**
 * Pure view-model helpers over the SUNAT history payload and the category
 * subtree rule (D5, D6, D7).
 */
export class SunatHistoryService {
  static statusLabel(status: TaxCalendarStatus): string {
    return STATUS_LABELS[status];
  }

  static conceptLabel(concept: TaxPaymentConcept | null): string {
    return concept ? CONCEPT_LABELS[concept] : 'Sin clasificar';
  }

  /** The payment's period, or its Lima month when it was assigned by date. */
  static periodForMonth(payment: TaxHistoryPayment): string {
    if (payment.period) return payment.period;
    return ZonedCalendar.monthKey(new Date(payment.date), LIMA_TIME_ZONE).key;
  }

  static regimeForCategory(
    category?: Category | null,
  ): RecurringIncomeTaxCategory {
    if (
      category?.taxCategory === 'FOURTH_CATEGORY_INCOME' ||
      category?.taxCategory === 'FIFTH_CATEGORY_INCOME'
    ) {
      return category.taxCategory;
    }
    return 'NONE';
  }

  static countLinkedReceiptsInYear(params: LinkedReceiptsCountParams): number {
    const { transactions, recurringIncomeId, year } = params;
    return transactions.filter((transaction) => {
      if (transaction.type !== 'INCOME') return false;
      if (transaction.recurringIncomeId !== recurringIncomeId) return false;
      const instant = new Date(transaction.date);
      if (Number.isNaN(instant.getTime())) return false;
      return ZonedCalendar.monthKey(instant, LIMA_TIME_ZONE).year === year;
    }).length;
  }

  /** Recursive descendant check with a visited set, mirroring Guilliman. */
  static isInCategoryTree(params: CategoryTreeParams): boolean {
    const { categoryId, rootCategoryId, categories } = params;
    if (!categoryId || !rootCategoryId) return false;

    const childrenByParent = new Map<string, string[]>();
    for (const category of categories) {
      if (!category.parentId) continue;
      const siblings = childrenByParent.get(category.parentId) ?? [];
      siblings.push(category.id);
      childrenByParent.set(category.parentId, siblings);
    }

    const visited = new Set<string>();
    const stack: string[] = [rootCategoryId];

    while (stack.length > 0) {
      const current = stack.pop() as string;
      if (current === categoryId) return true;
      if (visited.has(current)) continue;
      visited.add(current);
      const children = childrenByParent.get(current) ?? [];
      stack.push(...children);
    }

    return false;
  }

  /**
   * D6 local format validation, using the API's exact messages. Returns null
   * when the pair is valid.
   */
  static validatePaymentPeriod(
    concept: TaxPaymentConcept | null | undefined,
    rawPeriod: string | null | undefined,
  ): string | null {
    const period = (rawPeriod ?? '').trim();
    const effectiveConcept = concept ?? null;

    if (period && !effectiveConcept) {
      return 'taxPaymentPeriod requires taxPaymentConcept';
    }
    if (!effectiveConcept) return null;

    switch (effectiveConcept) {
      case 'FOURTH_CATEGORY_ADVANCE':
        return MONTH_PERIOD_PATTERN.test(period)
          ? null
          : 'taxPaymentPeriod must use the format YYYY-MM for FOURTH_CATEGORY_ADVANCE';
      case 'ANNUAL_REGULARIZATION':
        return YEAR_PERIOD_PATTERN.test(period)
          ? null
          : 'taxPaymentPeriod must use the format YYYY for ANNUAL_REGULARIZATION';
      case 'FINE':
      case 'OTHER':
        if (!period) return null;
        return YEAR_PERIOD_PATTERN.test(period) ||
          MONTH_PERIOD_PATTERN.test(period)
          ? null
          : 'taxPaymentPeriod must use the format YYYY or YYYY-MM';
      default:
        return null;
    }
  }
}
