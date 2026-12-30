import { ZonedCalendar } from './ZonedCalendar';

export type TimeWindowPreset =
  | 'MONTHLY'
  | 'BI_MONTHLY'
  | 'QUARTERLY'
  | 'SEMI_ANNUAL'
  | 'FULL_YEAR'
  | 'CUSTOM';

export interface DateRangeResult {
  preset: TimeWindowPreset;
  /** Local midnight of `startDay` in the session user zone. */
  startDate: Date;
  /** Local midnight of `endDay` in the session user zone (the last included day). */
  endDate: Date;
  /** First calendar day of the range (`YYYY-MM-DD`) in the session user zone. */
  startDay: string;
  /** Last calendar day of the range (`YYYY-MM-DD`), included. */
  endDay: string;
  formattedRange: string;
  label: string;
}

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

export class DateRangeService {
  /**
   * Calculates the exact start and end day of a preset relative to a reference
   * instant, in the session user's zone (S1, S4): the month is the `YYYY-MM` of
   * that instant in the user's zone, never the browser's or the server's.
   */
  static calculateRange(
    preset: TimeWindowPreset,
    customStart?: string | Date,
    customEnd?: string | Date,
    referenceDate: Date = new Date(),
    timezone?: string | null,
  ): DateRangeResult {
    const zone = ZonedCalendar.resolveZone(timezone);
    const reference = ZonedCalendar.monthKey(new Date(referenceDate), zone);

    let range: { startDay: string; endDay: string };
    let label: string;

    switch (preset) {
      case 'MONTHLY': {
        range = monthRange(reference, 0);
        label = 'Mensual (Este Mes)';
        break;
      }
      case 'BI_MONTHLY': {
        range = monthRange(reference, 1);
        label = 'Bimestral (2 Meses)';
        break;
      }
      case 'QUARTERLY': {
        range = monthRange(reference, 2);
        label = 'Trimestral (Cuarto de Año)';
        break;
      }
      case 'SEMI_ANNUAL': {
        range = monthRange(reference, 5);
        label = 'Semestral (6 Meses)';
        break;
      }
      case 'FULL_YEAR': {
        range = {
          startDay: `${pad4(reference.year)}-01-01`,
          endDay: `${pad4(reference.year)}-12-31`,
        };
        label = `Año Completo (${reference.year})`;
        break;
      }
      case 'CUSTOM': {
        range = {
          startDay:
            this.toDayKey(customStart, zone) ??
            firstDayOfMonth(reference.year, reference.month),
          endDay:
            this.toDayKey(customEnd, zone) ??
            lastDayOfMonth(reference.year, reference.month),
        };
        label = 'Rango Personalizado';
        break;
      }
    }

    return {
      preset,
      startDate: this.startOfDayKey(range.startDay, zone),
      endDate: this.startOfDayKey(range.endDay, zone),
      startDay: range.startDay,
      endDay: range.endDay,
      formattedRange: this.formatDateRange(range.startDay, range.endDay),
      label,
    };
  }

  /**
   * Formats a pair of calendar days in a clean, human-readable Spanish locale
   * string, without shifting them through the machine zone.
   */
  static formatDateRange(startDay: string, endDay: string): string {
    return `${ZonedCalendar.formatDayKey(startDay, 'D MMM YYYY')} - ${ZonedCalendar.formatDayKey(endDay, 'D MMM YYYY')}`;
  }

  /**
   * Whether a stored date falls inside the range, compared by calendar day in
   * the session user's zone (S1). A date-only row stored at midday keeps its
   * day in every zone; a row stored at `00:00Z` reads as the previous day west
   * of UTC, the same edge Guilliman reports (L5.5).
   */
  static containsDate(
    range: Pick<
      DateRangeResult,
      'startDate' | 'endDate' | 'startDay' | 'endDay'
    >,
    date: string | Date,
    timezone?: string | null,
  ): boolean {
    const day = ZonedCalendar.dayKey(date, timezone);

    return day !== '' && day >= range.startDay && day <= range.endDay;
  }

  /**
   * Formats a date to YYYY-MM-DD for standard date input elements, in the
   * session user's zone.
   */
  static toInputDateString(
    date: Date | string,
    timezone?: string | null,
  ): string {
    return ZonedCalendar.dayKey(date, timezone);
  }

  private static startOfDayKey(dayKey: string, zone: string): Date {
    const [year, month, day] = dayKey.split('-').map(Number);
    return ZonedCalendar.startOfDay(year, month, day, zone);
  }

  private static toDayKey(
    value: string | Date | undefined,
    zone: string,
  ): string | null {
    if (value === undefined || value === '') return null;

    if (typeof value === 'string' && DAY_KEY_PATTERN.test(value.trim())) {
      return value.trim();
    }

    const day = ZonedCalendar.dayKey(
      typeof value === 'string' ? new Date(value) : value,
      zone,
    );

    return day === '' ? null : day;
  }
}

function pad4(value: number): string {
  return value.toString().padStart(4, '0');
}

function normalizeYearMonth(
  year: number,
  month: number,
): { year: number; month: number } {
  const base = new Date(Date.UTC(year, month - 1, 1));

  return { year: base.getUTCFullYear(), month: base.getUTCMonth() + 1 };
}

function monthRange(
  reference: { year: number; month: number },
  monthsBack: number,
): { startDay: string; endDay: string } {
  const first = normalizeYearMonth(
    reference.year,
    reference.month - monthsBack,
  );

  return {
    startDay: firstDayOfMonth(first.year, first.month),
    endDay: lastDayOfMonth(reference.year, reference.month),
  };
}

function firstDayOfMonth(year: number, month: number): string {
  const normalized = normalizeYearMonth(year, month);
  return `${pad4(normalized.year)}-${pad(normalized.month)}-01`;
}

function lastDayOfMonth(year: number, month: number): string {
  const normalized = normalizeYearMonth(year, month);
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(Date.UTC(normalized.year, normalized.month, 0));

  return `${pad4(normalized.year)}-${pad(normalized.month)}-${pad(lastDay.getUTCDate())}`;
}
