import type { RecurringIncomeTaxCategory } from '../entities/RecurringIncome';

export interface WithholdingParams {
  amount: number;
  currency: string;
  /** Unused; the withholding threshold is always PEN (D10). */
  baseCurrency?: string;
  convertToPen: (amount: number, from: string) => number;
}

/**
 * Shared 8% withholding suggestion (D10): the amount is evaluated in its
 * PEN-equivalent against a strict S/ 1,500 threshold. PEN keeps the historic
 * math; every other currency converts first.
 */
export class TaxWithholdingService {
  static readonly PEN_THRESHOLD = 1500;
  static readonly RATE = 0.08;

  /** PEN-equivalent > 1500 -> round2(pen * 0.08), else 0. */
  static suggestForReceipt(params: WithholdingParams): number {
    const { amount, currency, convertToPen } = params;
    if (!Number.isFinite(amount) || amount <= 0) return 0;

    const normalizedCurrency = currency.toUpperCase();
    const penAmount =
      normalizedCurrency === 'PEN'
        ? amount
        : convertToPen(amount, normalizedCurrency);

    if (!Number.isFinite(penAmount) || penAmount <= this.PEN_THRESHOLD) {
      return 0;
    }

    return Math.round(penAmount * this.RATE * 100) / 100;
  }

  static formatRegimeLabel(taxCategory: RecurringIncomeTaxCategory): string {
    switch (taxCategory) {
      case 'FOURTH_CATEGORY_INCOME':
        return '4ta categoría';
      case 'FIFTH_CATEGORY_INCOME':
        return '5ta categoría';
      case 'NONE':
      default:
        return 'Sin régimen';
    }
  }
}
