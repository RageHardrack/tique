import type { Transaction } from '../entities/Transaction';
import type { SupportedCurrency } from '../entities/Account';

export interface ExchangeRates {
  USD: number;
  PEN: number;
  VES: number;
}

export const DEFAULT_EXCHANGE_RATES: ExchangeRates = {
  USD: 1,
  PEN: 3.75,
  VES: 39.5,
};

export class CurrencyConverter {
  /**
   * Converts an amount between two currencies using rates relative to USD (USD = 1.0).
   * Example: 100 PEN to USD = 100 / 3.75 = 26.666...
   * Example: 100 USD to VES = 100 * 39.5 = 3950
   * Example: 100 PEN to VES = (100 / 3.75) * 39.5 = 1053.33...
   */
  static convert(
    amount: number,
    from: string,
    to: string,
    rates: ExchangeRates = DEFAULT_EXCHANGE_RATES,
  ): number {
    const fromUpper = (from || 'USD').toUpperCase() as SupportedCurrency;
    const toUpper = (to || 'USD').toUpperCase() as SupportedCurrency;

    if (fromUpper === toUpper || !amount) {
      return amount;
    }

    const rateFrom = rates[fromUpper] ?? 1;
    const rateTo = rates[toUpper] ?? 1;

    if (rateFrom <= 0 || rateTo <= 0) {
      return amount;
    }

    // Convert from source currency to USD first, then to target currency
    const amountInUSD = amount / rateFrom;
    return amountInUSD * rateTo;
  }

  /**
   * Converts a transaction amount using the transaction's specific recorded exchange rate when available.
   * If no valid specific rate is provided, falls back to the standard rates.
   */
  static convertTransaction(
    amount: number,
    from: string,
    to: string,
    exchangeRate?: number | null,
    rates: ExchangeRates = DEFAULT_EXCHANGE_RATES,
    transactionType?: string,
  ): number {
    const fromUpper = (from || 'USD').toUpperCase() as SupportedCurrency;
    const toUpper = (to || 'USD').toUpperCase() as SupportedCurrency;

    if (fromUpper === toUpper || !amount) {
      return amount;
    }

    if (
      exchangeRate !== null &&
      exchangeRate !== undefined &&
      exchangeRate > 0
    ) {
      if (fromUpper === 'VES') {
        const amountInUSD = amount / exchangeRate;
        if (toUpper === 'USD') {
          return amountInUSD;
        }
        const rateTo = rates[toUpper] ?? 1;
        return amountInUSD * rateTo;
      }

      if (toUpper === 'VES') {
        // A rate stored on a USD income row is not VES per USD: the backend stores
        // SUNAT's PEN-per-USD buy rate there, so reading it as VES would turn USD
        // 600 into 2,038.80 VES instead of 23,700. Every other row, transfers and
        // expenses included, keeps its stored rate exactly as before.
        const usdIncome =
          fromUpper === 'USD' &&
          (transactionType || '').toUpperCase() === 'INCOME';

        if (!usdIncome) {
          const amountInUSD =
            fromUpper === 'USD' ? amount : amount / (rates[fromUpper] ?? 1);
          return amountInUSD * exchangeRate;
        }

        return this.convert(amount, fromUpper, toUpper, rates);
      }
    }

    return this.convert(amount, from, to, rates);
  }

  /**
   * Converts one transaction row through the row-type-aware path, so callers
   * never read `Transaction.exchangeRate` themselves: this class stays the only
   * reader of that field (Multicurrency rules of the monthly plan spec).
   */
  static convertTransactionRow(
    transaction: Pick<Transaction, 'amount' | 'exchangeRate' | 'type'>,
    from: string,
    to: string,
    rates: ExchangeRates = DEFAULT_EXCHANGE_RATES,
  ): number {
    return this.convertTransaction(
      transaction.amount,
      from,
      to,
      transaction.exchangeRate,
      rates,
      transaction.type,
    );
  }
}
