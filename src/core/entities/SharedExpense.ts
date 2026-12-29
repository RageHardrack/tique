import type { RecurrenceFrequency } from './Subscription';

export type HouseholdRole = 'OWNER' | 'MEMBER';
export type MemberStatus = 'ACTIVE' | 'REMOVED';
export type InvitationStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'CANCELLED';
export type SplitMethod = 'EQUAL' | 'PERCENT' | 'FIXED' | 'SHARES';
export type SharedBillStatus = 'OPEN' | 'PARTIAL' | 'SETTLED' | 'VOID';
export type SettlementStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED';

export interface Household {
  id: string;
  name: string;
  role: HouseholdRole;
  memberCount: number;
  createdAt: string;
}

export interface HouseholdMember {
  /** Guilliman returns the user id as the member id. */
  id: string;
  name: string | null;
  email: string;
  role: HouseholdRole;
  status?: MemberStatus;
  joinedAt?: string;
}

export interface HouseholdDetail extends Household {
  members: HouseholdMember[];
}

/**
 * Received invitations carry the household/inviter summary; invitations sent
 * by the household carry the normalized email and status.
 */
export interface HouseholdInvitation {
  id: string;
  householdId?: string;
  householdName?: string;
  invitedEmail?: string;
  invitedByName?: string | null;
  status?: InvitationStatus;
  createdAt?: string;
}

export interface TemplateParticipant {
  id?: string;
  templateId?: string;
  userId: string;
  splitValue?: number | null;
  categoryId?: string | null;
}

export interface SharedBillTemplate {
  id: string;
  householdId: string;
  createdById: string;
  name: string;
  estimatedAmount: number;
  currency: string;
  frequency: RecurrenceFrequency;
  customIntervalDays?: number | null;
  nextDueDate: string;
  isActive: boolean;
  splitMethod: SplitMethod;
  payerUserId: string;
  createdAt: string;
  updatedAt: string;
  participants: TemplateParticipant[];
}

export interface SharedBillShare {
  id: string;
  billId: string;
  userId: string;
  amount: number;
  amountSettled: number;
  createdAt: string;
  updatedAt: string;
}

export interface Settlement {
  id: string;
  billId: string;
  shareId: string;
  debtorUserId: string;
  creditorUserId: string;
  amount: number;
  currency: string;
  paidAmount?: number | null;
  paidCurrency?: string | null;
  exchangeRate?: number | null;
  status: SettlementStatus;
  markedByUserId: string;
  confirmedByUserId?: string | null;
  rejectionReason?: string | null;
  markedAt: string;
  respondedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SharedBill {
  id: string;
  householdId: string;
  templateId?: string | null;
  createdById: string;
  payerUserId: string;
  name: string;
  amount: number;
  currency: string;
  splitMethod: SplitMethod;
  periodKey?: string | null;
  status: SharedBillStatus;
  payerCategoryId?: string | null;
  payerTransactionId?: string | null;
  createdAt: string;
  updatedAt: string;
  shares: SharedBillShare[];
  settlements: Settlement[];
}

export interface HouseholdBalance {
  householdId: string;
  currency: string;
  counterpartyUserId: string;
  counterpartyName: string;
  youOwe: number;
  theyOwe: number;
}

export interface BillParticipantInput {
  userId: string;
  splitValue?: number | null;
}

export interface TemplateParticipantInput {
  userId: string;
  splitValue?: number | null;
  categoryId?: string | null;
}

export interface SharedBillTemplateInput {
  name: string;
  estimatedAmount: number;
  currency?: string;
  frequency?: RecurrenceFrequency;
  customIntervalDays?: number | null;
  nextDueDate: string;
  isActive?: boolean;
  splitMethod?: SplitMethod;
  payerUserId: string;
  participants: TemplateParticipantInput[];
}

export interface UpdateSharedBillTemplateInput {
  name?: string;
  estimatedAmount?: number;
  currency?: string;
  frequency?: RecurrenceFrequency;
  customIntervalDays?: number | null;
  nextDueDate?: string;
  isActive?: boolean;
  splitMethod?: SplitMethod;
  payerUserId?: string;
  participants?: TemplateParticipantInput[];
}

export interface CreateSharedBillInput {
  name: string;
  amount: number;
  currency?: string;
  splitMethod?: SplitMethod;
  payerUserId: string;
  participants: BillParticipantInput[];
  payerCategoryId?: string | null;
  occurredAt?: string;
}

export interface ConfirmSharedBillPeriodInput {
  periodKey: string;
  amount: number;
  splitMethod?: SplitMethod;
  payerUserId?: string;
  participants?: BillParticipantInput[];
  payerCategoryId?: string | null;
}

export interface UpdateSharedBillInput {
  amount?: number;
  splitMethod?: SplitMethod;
  participants?: BillParticipantInput[];
  payerCategoryId?: string | null;
}

export interface CreateSettlementInput {
  amount: number;
  paidAmount?: number | null;
  paidCurrency?: string | null;
  exchangeRate?: number | null;
}

export interface ConfirmSettlementInput {
  creditorAccountId?: string | null;
  debtorAccountId?: string | null;
  debtorCategoryId?: string | null;
  exchangeRate?: number | null;
}

/**
 * UI payload for a payer's confirm action: the selected category is applied to
 * the bill through PATCH bills before confirming, and is never part of the
 * confirm endpoint payload itself.
 */
export interface ConfirmSettlementActionPayload
  extends ConfirmSettlementInput {
  payerCategoryId?: string | null;
}

export interface RejectSettlementInput {
  reason?: string | null;
}

export interface SharedBillFilters {
  status?: SharedBillStatus;
  from?: string;
  to?: string;
}

export interface SplitFormParticipant {
  userId: string;
  selected: boolean;
  splitValue: number | null;
}

export interface SplitFormState {
  method: SplitMethod;
  payerUserId: string;
  participants: SplitFormParticipant[];
}
