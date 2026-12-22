import { ApiClient } from './api-client';
import type {
  ApplyTaxCategoryResult,
  ReceiveRecurringIncomeInput,
  ReceiveRecurringIncomeResult,
  RecurringIncome,
  RecurringIncomeInput,
} from '../../core/entities/RecurringIncome';

/**
 * Guilliman `/recurring-incomes` endpoints. The owner always comes from the
 * token, so no request sends a `userId`.
 */
export class RecurringIncomeApiClient {
  static getAll(token?: string | null): Promise<RecurringIncome[]> {
    return ApiClient.get<RecurringIncome[]>('/recurring-incomes', token);
  }

  static getById(id: string, token?: string | null): Promise<RecurringIncome> {
    return ApiClient.get<RecurringIncome>(`/recurring-incomes/${id}`, token);
  }

  static create(
    payload: RecurringIncomeInput,
    token?: string | null,
  ): Promise<RecurringIncome> {
    return ApiClient.post<RecurringIncome>(
      '/recurring-incomes',
      payload,
      token,
    );
  }

  static update(
    id: string,
    payload: Partial<RecurringIncomeInput> & { isActive?: boolean },
    token?: string | null,
  ): Promise<RecurringIncome> {
    return ApiClient.put<RecurringIncome>(
      `/recurring-incomes/${id}`,
      payload,
      token,
    );
  }

  /** `Registrar cobro`: creates the INCOME transaction and advances the due date. */
  static receive(
    id: string,
    payload: ReceiveRecurringIncomeInput = {},
    token?: string | null,
  ): Promise<ReceiveRecurringIncomeResult> {
    return ApiClient.post<ReceiveRecurringIncomeResult>(
      `/recurring-incomes/${id}/receive`,
      payload,
      token,
    );
  }

  /** D3: applies the stored regime to this Lima year's linked receipts. */
  static applyTaxCategory(
    id: string,
    token?: string | null,
  ): Promise<ApplyTaxCategoryResult> {
    return ApiClient.post<ApplyTaxCategoryResult>(
      `/recurring-incomes/${id}/apply-tax-category`,
      {},
      token,
    );
  }

  static remove(id: string, token?: string | null): Promise<void> {
    return ApiClient.delete<void>(`/recurring-incomes/${id}`, token);
  }
}
