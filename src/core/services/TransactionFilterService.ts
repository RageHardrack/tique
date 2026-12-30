import { ZonedCalendar } from './ZonedCalendar';
import type { Account } from '../entities/Account';
import type { Category } from '../entities/Category';
import type { Transaction, TransactionType } from '../entities/Transaction';

export type DateFilterPreset =
  'ALL_TIME' | 'THIS_MONTH' | 'LAST_MONTH' | 'LAST_30_DAYS';

export interface FilterCriteria {
  searchTerm?: string;
  type?: 'ALL' | TransactionType;
  accountId?: string;
  categoryId?: string;
  datePreset?: DateFilterPreset;
  startDate?: string;
  endDate?: string;
}

export interface FilterOptions {
  /** IANA zone of the session user (`user.timezone ?? 'UTC'`). */
  timezone?: string | null;
  /** Reference instant, so the day and month presets stay testable. */
  now?: Date;
}

export class TransactionFilterService {
  /**
   * Filters transactions based on multi-criteria filter options.
   */
  static filter(
    transactions: Transaction[],
    criteria: FilterCriteria,
    accounts: Account[] = [],
    categories: Category[] = [],
    options: FilterOptions = {},
  ): Transaction[] {
    const searchLower = (criteria.searchTerm || '').trim().toLowerCase();
    const accountsMap = new Map<string, string>(
      accounts.map((a) => [a.id, a.name.toLowerCase()]),
    );
    const categoriesMap = new Map<string, string>(
      categories.map((c) => [c.id, c.name.toLowerCase()]),
    );

    // Every preset is a calendar day or month decision in the session user's
    // zone (S1, S4), the same rule Guilliman applies to `list_transactions`.
    const { timezone, now = new Date() } = options;
    const currentMonth = ZonedCalendar.monthKey(now, timezone);
    const previousMonth = previousMonthOf(currentMonth);

    return transactions.filter((tx) => {
      // 1. Type Filter
      if (criteria.type && criteria.type !== 'ALL') {
        if (tx.type !== criteria.type) return false;
      }

      // 2. Account Filter
      if (criteria.accountId) {
        const matchesSource = tx.accountId === criteria.accountId;
        const matchesDest = tx.destinationAccountId === criteria.accountId;
        if (!matchesSource && !matchesDest) return false;
      }

      // 3. Category Filter
      if (criteria.categoryId) {
        if (criteria.categoryId === 'UNCATEGORIZED') {
          if (tx.categoryId) return false;
        } else {
          if (tx.categoryId !== criteria.categoryId) return false;
        }
      }

      // 4. Date Preset Filter
      if (criteria.datePreset === 'THIS_MONTH') {
        if (
          ZonedCalendar.monthKey(new Date(tx.date), timezone).key !==
          currentMonth.key
        ) {
          return false;
        }
      } else if (criteria.datePreset === 'LAST_MONTH') {
        if (
          ZonedCalendar.monthKey(new Date(tx.date), timezone).key !==
          previousMonth.key
        ) {
          return false;
        }
      } else if (criteria.datePreset === 'LAST_30_DAYS') {
        const today = ZonedCalendar.dayNumber(now, timezone);
        const txDay = ZonedCalendar.dayNumber(tx.date, timezone);
        if (Number.isNaN(txDay) || txDay < today - 30) return false;
      }

      // 5. Custom Date Range, compared by calendar day in the user zone
      if (criteria.startDate) {
        const startDay = ZonedCalendar.dayKey(criteria.startDate, timezone);
        if (ZonedCalendar.dayKey(tx.date, timezone) < startDay) return false;
      }
      if (criteria.endDate) {
        const endDay = ZonedCalendar.dayKey(criteria.endDate, timezone);
        if (ZonedCalendar.dayKey(tx.date, timezone) > endDay) return false;
      }

      // 6. Text Search (Note, Amount, Account Name, Category Name)
      if (searchLower) {
        const noteMatch = (tx.note || '').toLowerCase().includes(searchLower);
        const amountMatch = tx.amount.toString().includes(searchLower);
        const accountName = accountsMap.get(tx.accountId) || '';
        const destAccountName = tx.destinationAccountId
          ? accountsMap.get(tx.destinationAccountId) || ''
          : '';
        const accountMatch =
          accountName.includes(searchLower) ||
          destAccountName.includes(searchLower);
        const categoryName = tx.categoryId
          ? categoriesMap.get(tx.categoryId) || ''
          : 'general / sin categoría sin categoria';
        const categoryMatch = categoryName.includes(searchLower);

        if (!noteMatch && !amountMatch && !accountMatch && !categoryMatch) {
          return false;
        }
      }

      return true;
    });
  }
}

function previousMonthOf(month: { year: number; month: number }): {
  year: number;
  month: number;
  key: string;
} {
  const year = month.month === 1 ? month.year - 1 : month.year;
  const value = month.month === 1 ? 12 : month.month - 1;

  return {
    year,
    month: value,
    key: `${year.toString().padStart(4, '0')}-${value.toString().padStart(2, '0')}`,
  };
}
