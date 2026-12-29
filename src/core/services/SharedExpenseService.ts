import { ApiClient } from '../../infrastructure/api/api-client';
import type {
  ConfirmSettlementInput,
  ConfirmSharedBillPeriodInput,
  CreateSettlementInput,
  CreateSharedBillInput,
  Household,
  HouseholdBalance,
  HouseholdDetail,
  HouseholdInvitation,
  HouseholdMember,
  RejectSettlementInput,
  SharedBill,
  SharedBillFilters,
  SharedBillTemplate,
  SharedBillTemplateInput,
  UpdateSharedBillInput,
  UpdateSharedBillTemplateInput,
} from '../entities/SharedExpense';

/**
 * Guilliman shared-expense endpoints (`households`, `invitations`, templates,
 * bills and settlements). The caller always comes from the token.
 */
export class SharedExpenseService {
  // Households and invitations
  static listHouseholds(token?: string | null): Promise<Household[]> {
    return ApiClient.get<Household[]>('/households', token);
  }

  static createHousehold(
    name: string,
    token?: string | null,
  ): Promise<Household> {
    return ApiClient.post<Household>('/households', { name }, token);
  }

  static getHousehold(
    id: string,
    token?: string | null,
  ): Promise<HouseholdDetail> {
    return ApiClient.get<HouseholdDetail>(`/households/${id}`, token);
  }

  static renameHousehold(
    id: string,
    name: string,
    token?: string | null,
  ): Promise<Household> {
    return ApiClient.patch<Household>(`/households/${id}`, { name }, token);
  }

  static deleteHousehold(
    id: string,
    token?: string | null,
  ): Promise<{ success: boolean }> {
    return ApiClient.delete<{ success: boolean }>(`/households/${id}`, token);
  }

  static listMembers(
    householdId: string,
    token?: string | null,
  ): Promise<HouseholdMember[]> {
    return ApiClient.get<HouseholdMember[]>(
      `/households/${householdId}/members`,
      token,
    );
  }

  static removeMember(
    householdId: string,
    userId: string,
    token?: string | null,
  ): Promise<{ success: boolean }> {
    return ApiClient.delete<{ success: boolean }>(
      `/households/${householdId}/members/${userId}`,
      token,
    );
  }

  static leaveHousehold(
    householdId: string,
    token?: string | null,
  ): Promise<{ success: boolean }> {
    return ApiClient.post<{ success: boolean }>(
      `/households/${householdId}/leave`,
      {},
      token,
    );
  }

  static invite(
    householdId: string,
    email: string,
    token?: string | null,
  ): Promise<{ id: string; status: 'PENDING' }> {
    return ApiClient.post<{ id: string; status: 'PENDING' }>(
      `/households/${householdId}/invitations`,
      { email },
      token,
    );
  }

  static listSentInvitations(
    householdId: string,
    token?: string | null,
  ): Promise<HouseholdInvitation[]> {
    return ApiClient.get<HouseholdInvitation[]>(
      `/households/${householdId}/invitations`,
      token,
    );
  }

  static listMyInvitations(
    token?: string | null,
  ): Promise<HouseholdInvitation[]> {
    return ApiClient.get<HouseholdInvitation[]>('/invitations/me', token);
  }

  static acceptInvitation(
    id: string,
    token?: string | null,
  ): Promise<{ id: string; status: 'ACCEPTED' }> {
    return ApiClient.post<{ id: string; status: 'ACCEPTED' }>(
      `/invitations/${id}/accept`,
      {},
      token,
    );
  }

  static declineInvitation(
    id: string,
    token?: string | null,
  ): Promise<{ id: string; status: 'DECLINED' }> {
    return ApiClient.post<{ id: string; status: 'DECLINED' }>(
      `/invitations/${id}/decline`,
      {},
      token,
    );
  }

  static cancelInvitation(
    householdId: string,
    invitationId: string,
    token?: string | null,
  ): Promise<{ id: string; status: 'CANCELLED' }> {
    return ApiClient.delete<{ id: string; status: 'CANCELLED' }>(
      `/households/${householdId}/invitations/${invitationId}`,
      token,
    );
  }

  // Templates
  static listTemplates(
    householdId: string,
    token?: string | null,
  ): Promise<SharedBillTemplate[]> {
    return ApiClient.get<SharedBillTemplate[]>(
      `/households/${householdId}/templates`,
      token,
    );
  }

  static createTemplate(
    householdId: string,
    payload: SharedBillTemplateInput,
    token?: string | null,
  ): Promise<SharedBillTemplate> {
    return ApiClient.post<SharedBillTemplate>(
      `/households/${householdId}/templates`,
      payload,
      token,
    );
  }

  static updateTemplate(
    householdId: string,
    templateId: string,
    payload: UpdateSharedBillTemplateInput,
    token?: string | null,
  ): Promise<SharedBillTemplate> {
    return ApiClient.patch<SharedBillTemplate>(
      `/households/${householdId}/templates/${templateId}`,
      payload,
      token,
    );
  }

  static deleteTemplate(
    householdId: string,
    templateId: string,
    token?: string | null,
  ): Promise<{ success: boolean }> {
    return ApiClient.delete<{ success: boolean }>(
      `/households/${householdId}/templates/${templateId}`,
      token,
    );
  }

  // Bills and balances
  static listBills(
    householdId: string,
    filters: SharedBillFilters = {},
    token?: string | null,
  ): Promise<SharedBill[]> {
    const params = new URLSearchParams();
    if (filters.status) params.set('status', filters.status);
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    const query = params.toString();
    const suffix = query ? `?${query}` : '';
    return ApiClient.get<SharedBill[]>(
      `/households/${householdId}/bills${suffix}`,
      token,
    );
  }

  static createBill(
    householdId: string,
    payload: CreateSharedBillInput,
    token?: string | null,
  ): Promise<SharedBill> {
    return ApiClient.post<SharedBill>(
      `/households/${householdId}/bills`,
      payload,
      token,
    );
  }

  static confirmPeriod(
    householdId: string,
    templateId: string,
    payload: ConfirmSharedBillPeriodInput,
    token?: string | null,
  ): Promise<SharedBill> {
    return ApiClient.post<SharedBill>(
      `/households/${householdId}/templates/${templateId}/confirm-period`,
      payload,
      token,
    );
  }

  static getBill(
    householdId: string,
    billId: string,
    token?: string | null,
  ): Promise<SharedBill> {
    return ApiClient.get<SharedBill>(
      `/households/${householdId}/bills/${billId}`,
      token,
    );
  }

  static updateBill(
    householdId: string,
    billId: string,
    payload: UpdateSharedBillInput,
    token?: string | null,
  ): Promise<SharedBill> {
    return ApiClient.patch<SharedBill>(
      `/households/${householdId}/bills/${billId}`,
      payload,
      token,
    );
  }

  /** Payer-only update of the bill category used by the ledger reimbursement. */
  static updateBillPayerCategory(
    householdId: string,
    billId: string,
    payerCategoryId: string,
    token?: string | null,
  ): Promise<SharedBill> {
    return ApiClient.patch<SharedBill>(
      `/households/${householdId}/bills/${billId}`,
      { payerCategoryId },
      token,
    );
  }

  static voidBill(
    householdId: string,
    billId: string,
    token?: string | null,
  ): Promise<SharedBill> {
    return ApiClient.post<SharedBill>(
      `/households/${householdId}/bills/${billId}/void`,
      {},
      token,
    );
  }

  static linkPayerTransaction(
    householdId: string,
    billId: string,
    transactionId: string,
    token?: string | null,
  ): Promise<{ linked: true }> {
    return ApiClient.post<{ linked: true }>(
      `/households/${householdId}/bills/${billId}/link-payer-transaction`,
      { transactionId },
      token,
    );
  }

  static unlinkPayerTransaction(
    householdId: string,
    billId: string,
    token?: string | null,
  ): Promise<{ linked: false }> {
    return ApiClient.delete<{ linked: false }>(
      `/households/${householdId}/bills/${billId}/link-payer-transaction`,
      token,
    );
  }

  static listBalances(
    householdId: string,
    token?: string | null,
  ): Promise<HouseholdBalance[]> {
    return ApiClient.get<HouseholdBalance[]>(
      `/households/${householdId}/balances`,
      token,
    );
  }

  // Settlements
  static markPaid(
    householdId: string,
    billId: string,
    shareId: string,
    payload: CreateSettlementInput,
    token?: string | null,
  ): Promise<{ id: string; status: 'PENDING' }> {
    return ApiClient.post<{ id: string; status: 'PENDING' }>(
      `/households/${householdId}/bills/${billId}/shares/${shareId}/settlements`,
      payload,
      token,
    );
  }

  static recordPayment(
    householdId: string,
    billId: string,
    shareId: string,
    payload: CreateSettlementInput,
    token?: string | null,
  ): Promise<{ id: string; status: 'CONFIRMED' }> {
    return ApiClient.post<{ id: string; status: 'CONFIRMED' }>(
      `/households/${householdId}/bills/${billId}/shares/${shareId}/record-payment`,
      payload,
      token,
    );
  }

  static confirmSettlement(
    settlementId: string,
    payload: ConfirmSettlementInput,
    token?: string | null,
  ): Promise<{ id: string; status: 'CONFIRMED' }> {
    return ApiClient.post<{ id: string; status: 'CONFIRMED' }>(
      `/settlements/${settlementId}/confirm`,
      payload,
      token,
    );
  }

  static rejectSettlement(
    settlementId: string,
    payload: RejectSettlementInput = {},
    token?: string | null,
  ): Promise<{ id: string; status: 'REJECTED' }> {
    return ApiClient.post<{ id: string; status: 'REJECTED' }>(
      `/settlements/${settlementId}/reject`,
      payload,
      token,
    );
  }
}
