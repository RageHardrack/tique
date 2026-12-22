import { ApiClient } from './api-client';
import type {
  TaxDeductibleItem,
  TaxHistoryResult,
  TaxProfile,
  TaxProjectionResult,
} from '../../core/entities/Tax';

export interface UpdateTaxProfilePayload {
  taxProfileEnabled?: boolean;
  taxCountry?: string;
  taxRuc?: string;
  taxPaymentCategoryId?: string | null;
}

export class TaxApiClient {
  static async getProfile(
    userId: string,
    token?: string | null,
  ): Promise<TaxProfile> {
    return ApiClient.get<TaxProfile>(`/tax/profile/${userId}`, token);
  }

  static async updateProfile(
    userId: string,
    payload: UpdateTaxProfilePayload,
    token?: string | null,
  ): Promise<TaxProfile> {
    return ApiClient.patch<TaxProfile>(
      `/tax/profile/${userId}`,
      payload,
      token,
    );
  }

  static async getProjection(
    userId: string,
    year?: number,
    token?: string | null,
  ): Promise<TaxProjectionResult> {
    const query = year ? `?year=${year}` : '';
    return ApiClient.get<TaxProjectionResult>(
      `/tax/projection/${userId}${query}`,
      token,
    );
  }

  static async getDeductibles(
    userId: string,
    year?: number,
    token?: string | null,
  ): Promise<TaxDeductibleItem[]> {
    const query = year ? `?year=${year}` : '';
    return ApiClient.get<TaxDeductibleItem[]>(
      `/tax/deductibles/${userId}${query}`,
      token,
    );
  }

  static async getHistory(
    userId: string,
    year?: number,
    token?: string | null,
  ): Promise<TaxHistoryResult> {
    const query = year ? `?year=${year}` : '';
    return ApiClient.get<TaxHistoryResult>(
      `/tax/history/${userId}${query}`,
      token,
    );
  }
}
