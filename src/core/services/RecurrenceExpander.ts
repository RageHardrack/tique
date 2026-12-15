import type { RecurrenceFrequency } from '../entities/Subscription';
import { ZonedCalendar } from './ZonedCalendar';

export interface RecurrenceSource {
  nextDueDate: string;
  frequency: RecurrenceFrequency;
  customIntervalDays?: number | null;
  isActive: boolean;
}

const CUSTOM_DEFAULT_DAYS = 30;
const MAX_STEPS = 400;
const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function pad(value: number, length = 2): string {
  return value.toString().padStart(length, '0');
}

/**
 * The single place that answers "which calendar days of this month does a
 * recurring row fall on" (subscriptions and recurring incomes alike). Pure
 * TypeScript, no Vue, no store, no machine zone: stepping uses UTC
 * calendar-day arithmetic and mirrors Guilliman's `advanceDueDate` exactly,
 * including its month-end overflow, so a forecast date can never disagree with
 * the date a real `pay`/`receive` stores.
 */
export class RecurrenceExpander {
  /** `YYYY-MM-DD` days of the recurring row inside the zone month, ascending. */
  static expandInMonth(
    source: RecurrenceSource,
    year: number,
    month: number,
    timezone?: string | null,
  ): string[] {
    if (!source.isActive) return [];

    const startKey = ZonedCalendar.dayKey(source.nextDueDate, timezone);
    if (!DAY_KEY_PATTERN.test(startKey)) return [];

    const targetMonth = `${pad(year, 4)}-${pad(month)}`;
    const days: string[] = [];
    let current = startKey;

    for (let step = 0; step < MAX_STEPS; step += 1) {
      const currentMonth = current.slice(0, 7);

      if (currentMonth > targetMonth) break;
      if (currentMonth === targetMonth) days.push(current);

      const next = this.advanceDayKey(
        current,
        source.frequency,
        source.customIntervalDays,
      );
      if (!next) break;
      current = next;
    }

    return days;
  }

  /** Same step rule as Guilliman's advanceDueDate, on a calendar day key. */
  static advanceDayKey(
    dayKey: string,
    frequency: RecurrenceFrequency,
    customIntervalDays?: number | null,
  ): string {
    if (!DAY_KEY_PATTERN.test(dayKey)) return '';

    const [year, month, day] = dayKey.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    if (frequency === 'WEEKLY') {
      date.setUTCDate(date.getUTCDate() + 7);
    } else if (frequency === 'BIWEEKLY') {
      date.setUTCDate(date.getUTCDate() + 14);
    } else if (frequency === 'BIMONTHLY') {
      date.setUTCMonth(date.getUTCMonth() + 2);
    } else if (frequency === 'QUARTERLY') {
      date.setUTCMonth(date.getUTCMonth() + 3);
    } else if (frequency === 'SEMIANNUAL') {
      date.setUTCMonth(date.getUTCMonth() + 6);
    } else if (frequency === 'YEARLY') {
      date.setUTCFullYear(date.getUTCFullYear() + 1);
    } else if (frequency === 'CUSTOM') {
      const days =
        customIntervalDays && customIntervalDays > 0
          ? customIntervalDays
          : CUSTOM_DEFAULT_DAYS;
      date.setUTCDate(date.getUTCDate() + days);
    } else {
      date.setUTCMonth(date.getUTCMonth() + 1);
    }

    return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
}
