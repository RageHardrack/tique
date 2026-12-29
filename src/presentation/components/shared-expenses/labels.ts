import type { RecurrenceFrequency } from '../../../core/entities/Subscription';
import type {
  SharedBillStatus,
  SettlementStatus,
  SplitMethod,
} from '../../../core/entities/SharedExpense';

export const BILL_STATUS_LABELS: Record<SharedBillStatus, string> = {
  OPEN: 'Abierto',
  PARTIAL: 'Parcial',
  SETTLED: 'Liquidado',
  VOID: 'Anulado',
};

export const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = {
  PENDING: 'Pendiente de confirmación',
  CONFIRMED: 'Confirmado',
  REJECTED: 'Rechazado',
};

export const SPLIT_METHOD_LABELS: Record<SplitMethod, string> = {
  EQUAL: 'Partes iguales',
  PERCENT: 'Porcentaje',
  FIXED: 'Monto fijo',
  SHARES: 'Partes',
};

export const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quincenal',
  MONTHLY: 'Mensual',
  BIMONTHLY: 'Bimestral',
  QUARTERLY: 'Trimestral',
  SEMIANNUAL: 'Semestral',
  YEARLY: 'Anual',
  CUSTOM: 'Personalizado',
};
