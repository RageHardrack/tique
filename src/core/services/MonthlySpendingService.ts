import { ZonedCalendar } from './ZonedCalendar';
import type { Transaction } from '../entities/Transaction';
import type { SupportedCurrency } from '../entities/Account';
import { CurrencyConverter, type ExchangeRates } from './CurrencyConverter';

export interface SumExpensesByCategoryParams {
  transactions: Transaction[];
  year: number;
  month: number;
  /** IANA zone of the session user (`user.timezone ?? 'UTC'`). */
  timezone?: string | null;
  baseCurrency: SupportedCurrency;
  accountsCurrencyMap: Record<string, string>;
  convertFn: (
    amount: number,
    fromCurrency: string,
    toCurrency: SupportedCurrency,
  ) => number;
  /** Live rate table of the exchange-rates store; defaults only as a fallback. */
  exchangeRates?: ExchangeRates;
}

export class MonthlySpendingService {
  /**
   * The transactions of one month in the session user's zone (S1, S4): the
   * half-open window `[local midnight of day 1, local midnight of day 1 of the
   * next month)` in that zone, so the month a row is counted in is the month the
   * user lives in.
   */
  static filterByMonth(
    transactions: Transaction[],
    year: number,
    month: number,
    timezone?: string | null,
  ): Transaction[] {
    const { start, end } = ZonedCalendar.monthWindow(year, month, timezone);
    const startTime = start.getTime();
    const endTime = end.getTime();

    return transactions.filter((transaction) => {
      if (!transaction.date) return false;

      const date = new Date(transaction.date);
      if (Number.isNaN(date.getTime())) return false;

      const time = date.getTime();
      return time >= startTime && time < endTime;
    });
  }

  /**
   * Income, expense and reimbursement movements of the current calendar month
   * in the session user's zone (S1, S4): the month key of `now` in that zone,
   * then `filterByMonth` over its half-open local-month window. Transfers are
   * excluded because no dashboard card or chart counts them; reimbursements are
   * kept so expense totals can net them.
   */
  static filterCurrentMonth(
    transactions: Transaction[],
    timezone?: string | null,
    now: Date = new Date(),
  ): Transaction[] {
    const { year, month } = ZonedCalendar.monthKey(now, timezone);

    return this.filterByMonth(transactions, year, month, timezone).filter(
      (transaction) =>
        transaction.type === 'INCOME' ||
        transaction.type === 'EXPENSE' ||
        transaction.type === 'REIMBURSEMENT',
    );
  }

  static sumExpensesByCategory({
    transactions,
    year,
    month,
    timezone,
    baseCurrency,
    accountsCurrencyMap,
    convertFn,
    exchangeRates,
  }: SumExpensesByCategoryParams): Record<string, number> {
    const spentByCategory: Record<string, number> = {};
    const monthTransactions = this.filterByMonth(
      transactions,
      year,
      month,
      timezone,
    );

    for (const transaction of monthTransactions) {
      if (
        (transaction.type !== 'EXPENSE' &&
          transaction.type !== 'REIMBURSEMENT') ||
        transaction.categoryId === null ||
        transaction.categoryId === undefined
      ) {
        continue;
      }

      const sourceCurrency =
        accountsCurrencyMap[transaction.accountId] || 'USD';
      const converted =
        transaction.exchangeRate !== null &&
        transaction.exchangeRate !== undefined &&
        transaction.exchangeRate > 0
          ? CurrencyConverter.convertTransaction(
              transaction.amount,
              sourceCurrency,
              baseCurrency,
              transaction.exchangeRate,
              exchangeRates,
              transaction.type,
            )
          : convertFn(transaction.amount, sourceCurrency, baseCurrency);

      const signed =
        transaction.type === 'REIMBURSEMENT' ? -converted : converted;
      spentByCategory[transaction.categoryId] =
        (spentByCategory[transaction.categoryId] || 0) + signed;
    }

    return spentByCategory;
  }
}
