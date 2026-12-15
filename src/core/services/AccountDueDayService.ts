export const PAYMENT_DUE_DAY_NOT_CONFIGURED = 'Día de pago no configurado';

const MIN_DAY = 1;
const MAX_DAY = 31;

/**
 * Reads `Account.paymentDueDay` faithfully: a day 1–31 or `null`. The API
 * stores no default, so an unset day is never guessed as day 5 (D11).
 */
export class AccountDueDayService {
  static isValid(value: unknown): boolean {
    if (value === null || value === undefined || value === '') return false;
    const day = Number(value);
    return Number.isInteger(day) && day >= MIN_DAY && day <= MAX_DAY;
  }

  static parse(value: unknown): number | null {
    return this.isValid(value) ? Number(value) : null;
  }

  static describe(value: number | null | undefined): string {
    const day = this.parse(value);
    return day === null ? PAYMENT_DUE_DAY_NOT_CONFIGURED : `Día ${day}`;
  }
}
