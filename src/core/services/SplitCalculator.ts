import type { SplitFormState } from '../entities/SharedExpense';

export interface SplitInput {
  method: 'EQUAL' | 'PERCENT' | 'FIXED' | 'SHARES';
  total: number;
  payerUserId: string;
  participants: { userId: string; splitValue?: number | null }[];
}

export interface SplitShare {
  userId: string;
  amount: number; // 2 decimals, half-up
}

export interface SplitPreview {
  shares: SplitShare[];
  validationMessage: string | null;
}

const TOLERANCE = 0.0001;

/** True 2-decimal half-up rounding on a scaled value (mirrors Guilliman). */
function round2(value: number): number {
  if (!Number.isFinite(value)) {
    return value;
  }
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * 100 + 1e-9)) / 100;
}

/**
 * Preview copy of Guilliman's authoritative `SplitCalculator` (D8). Used only
 * to preview shares in the split editor; persisted shares always come from
 * Guilliman. Same validations, rounding and remainder rule as the server.
 */
export class SplitCalculator {
  static calculate(input: SplitInput): SplitShare[] {
    const { method, total, payerUserId, participants } = input;

    if (!(total > 0)) {
      throw new Error('Total must be greater than 0');
    }
    if (participants.length === 0) {
      throw new Error('At least one participant is required');
    }
    const uniqueUsers = new Set(participants.map((p) => p.userId));
    if (uniqueUsers.size !== participants.length) {
      throw new Error('Participant userIds must be unique');
    }

    const rawAmounts = participants.map((participant) =>
      this.rawAmount(method, total, participants, participant),
    );
    const shares: SplitShare[] = participants.map((participant, index) => ({
      userId: participant.userId,
      amount: round2(rawAmounts[index]),
    }));

    const targetTotal = round2(total);
    const roundedSum = shares.reduce(
      (acc, share) => round2(acc + share.amount),
      0,
    );
    const remainder = round2(targetTotal - roundedSum);

    if (remainder !== 0) {
      const targetUserId = uniqueUsers.has(payerUserId)
        ? payerUserId
        : [...uniqueUsers].sort((left, right) => left.localeCompare(right))[0];
      const target = shares.find((share) => share.userId === targetUserId);
      if (target) {
        target.amount = round2(target.amount + remainder);
      }
    }

    return shares;
  }

  private static rawAmount(
    method: SplitInput['method'],
    total: number,
    participants: SplitInput['participants'],
    participant: SplitInput['participants'][number],
  ): number {
    switch (method) {
      case 'EQUAL':
        return total / participants.length;
      case 'PERCENT': {
        const sum = participants.reduce(
          (acc, current) => acc + this.numericSplitValue(current.splitValue),
          0,
        );
        const value = this.numericSplitValue(participant.splitValue);
        if (
          participants.some(
            (current) => !(this.numericSplitValue(current.splitValue) > 0),
          ) ||
          Math.abs(sum - 100) > TOLERANCE
        ) {
          throw new Error('PERCENT shares must sum to 100');
        }
        return (total * value) / 100;
      }
      case 'FIXED': {
        const sum = participants.reduce(
          (acc, current) => acc + this.numericSplitValue(current.splitValue),
          0,
        );
        const value = this.numericSplitValue(participant.splitValue);
        if (
          participants.some(
            (current) => !(this.numericSplitValue(current.splitValue) > 0),
          ) ||
          Math.abs(sum - total) > TOLERANCE
        ) {
          throw new Error('FIXED shares must sum to the bill total');
        }
        return value;
      }
      case 'SHARES': {
        const weights = participants.map((current) =>
          this.numericSplitValue(current.splitValue),
        );
        if (weights.some((weight) => !(weight > 0))) {
          throw new Error('SHARES weights must be positive');
        }
        const weightSum = weights.reduce((acc, weight) => acc + weight, 0);
        const value = this.numericSplitValue(participant.splitValue);
        return (total * value) / weightSum;
      }
      default:
        throw new Error('Unsupported split method');
    }
  }

  private static numericSplitValue(value: number | null | undefined): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  }
}

const LOCAL_SPLIT_MESSAGES: Record<string, string> = {
  'PERCENT shares must sum to 100': 'La suma de porcentajes debe ser 100',
  'FIXED shares must sum to the bill total':
    'La suma de montos debe ser igual al total',
  'SHARES weights must be positive': 'Las partes deben ser mayores a 0',
  'At least one participant is required': 'Selecciona al menos un participante',
  'Total must be greater than 0': 'El monto debe ser mayor a 0',
  'Participant userIds must be unique': 'Los participantes no pueden repetirse',
};

/** Translates the authoritative split errors to the local Spanish guards. */
export function localizeSplitError(message: string): string {
  return LOCAL_SPLIT_MESSAGES[message] ?? message;
}

/** Converts the split editor UI state into a SplitCalculator input. */
export function buildSplitInput(
  state: SplitFormState,
  total: number,
): SplitInput {
  return {
    method: state.method,
    total,
    payerUserId: state.payerUserId,
    participants: state.participants
      .filter((participant) => participant.selected)
      .map((participant) => ({
        userId: participant.userId,
        splitValue: participant.splitValue,
      })),
  };
}

/** Preview shares and the Spanish validation message for the editor. */
export function previewSplit(
  state: SplitFormState,
  total: number,
): SplitPreview {
  const selected = state.participants.filter(
    (participant) => participant.selected,
  );
  if (selected.length === 0) {
    return {
      shares: [],
      validationMessage: localizeSplitError(
        'At least one participant is required',
      ),
    };
  }

  try {
    return {
      shares: SplitCalculator.calculate(buildSplitInput(state, total)),
      validationMessage: null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { shares: [], validationMessage: localizeSplitError(message) };
  }
}
