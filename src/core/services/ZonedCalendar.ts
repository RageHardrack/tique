import dayjs from 'dayjs';
import 'dayjs/locale/es';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

export interface ZonedYearMonth {
  year: number;
  month: number;
  key: string;
}

export interface ZonedMonthWindow {
  /** Local midnight of day 1, inclusive. */
  start: Date;
  /** Local midnight of day 1 of the next month, exclusive. */
  end: Date;
}

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * SUNAT deadlines are legal Peruvian dates whatever zone the user is in (S2),
 * so tax surfaces use this fixed calendar instead of `user.timezone`, the same
 * default fiscal year Guilliman uses.
 */
export const LIMA_TIME_ZONE = 'America/Lima';

function pad(value: number, length = 2): string {
  return value.toString().padStart(length, '0');
}

/**
 * Every finance day and month decision of the app, in one place, with the same
 * rule as Guilliman (S4): `zone = user.timezone ?? 'UTC'`, a month is the
 * `YYYY-MM` of the instant in that zone, and a month window is
 * `[local midnight of day 1, local midnight of day 1 of the next month)` in
 * that zone. Pure and zone-explicit, so nothing depends on the machine zone and
 * no service hides a global behind a default.
 */
export class ZonedCalendar {
  /**
   * The zone a user's days and months are counted in (S1). A missing zone keeps
   * today's production behavior, UTC (so no stored data changes meaning until
   * the user has one). A value the runtime cannot resolve, which the API already
   * refuses, also falls back to UTC instead of throwing inside a render.
   */
  static resolveZone(timezone?: string | null): string {
    if (!timezone) return 'UTC';
    return this.isUsableZone(timezone) ? timezone : 'UTC';
  }

  /** `YYYY-MM` of the instant in the zone (S1). */
  static monthKey(date: Date, timezone?: string | null): ZonedYearMonth {
    const zoned = dayjs(date).tz(this.resolveZone(timezone));
    const year = zoned.year();
    const month = zoned.month() + 1;

    return {
      year,
      month,
      key: `${pad(year, 4)}-${pad(month)}`,
    };
  }

  /**
   * The `YYYY-MM-DD` calendar day of an instant in the zone. A bare
   * `YYYY-MM-DD` is already a calendar day (a date-only row) and is returned
   * unchanged, so a row stored at 12:00Z keeps its day from UTC-11 to UTC+11.
   */
  static dayKey(date: Date | string, timezone?: string | null): string {
    if (typeof date === 'string') {
      const trimmed = date.trim();
      if (DAY_KEY_PATTERN.test(trimmed)) return trimmed;
    }

    const instant = typeof date === 'string' ? new Date(date) : date;
    if (Number.isNaN(instant.getTime())) return '';

    return dayjs(instant).tz(this.resolveZone(timezone)).format('YYYY-MM-DD');
  }

  /**
   * Days since 1970-01-01 of the zone day, so differences between two calendar
   * days are exact whole days even across a DST change.
   */
  static dayNumber(date: Date | string, timezone?: string | null): number {
    const key = this.dayKey(date, timezone);
    const match = DAY_KEY_PATTERN.exec(key);
    if (!match) return Number.NaN;

    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day) / MS_PER_DAY;
  }

  /**
   * `[local midnight of day 1, local midnight of day 1 of the next month)` for
   * the requested zone month (S1). `month` may overflow, like `Date` months.
   */
  static monthWindow(
    year: number,
    month: number,
    timezone?: string | null,
  ): ZonedMonthWindow {
    const zone = this.resolveZone(timezone);
    const first = this.normalizeYearMonth(year, month);
    const next = this.normalizeYearMonth(first.year, first.month + 1);

    return {
      start: this.startOfDay(first.year, first.month, 1, zone),
      end: this.startOfDay(next.year, next.month, 1, zone),
    };
  }

  /** Local midnight of a calendar day in the zone. */
  static startOfDay(
    year: number,
    month: number,
    day: number,
    timezone?: string | null,
  ): Date {
    const zone = this.resolveZone(timezone);
    const normalized = this.normalizeYearMonth(year, month);
    const key = `${pad(normalized.year, 4)}-${pad(normalized.month)}-${pad(day)}`;

    return dayjs.tz(`${key} 00:00:00`, zone).toDate();
  }

  /** Formats a calendar day with the app's Spanish short-month convention. */
  static formatDayKey(dayKey: string, formatStr: string): string {
    return dayjs.utc(dayKey).locale('es').format(formatStr);
  }

  private static normalizeYearMonth(
    year: number,
    month: number,
  ): { year: number; month: number } {
    const base = new Date(Date.UTC(year, month - 1, 1));

    return { year: base.getUTCFullYear(), month: base.getUTCMonth() + 1 };
  }

  private static isUsableZone(zone: string): boolean {
    // Same rule as Guilliman's `isIanaTimezone`: a raw offset is not a zone a
    // person picks, and newer runtimes would accept it here.
    if (zone.startsWith('+') || zone.startsWith('-')) return false;

    try {
      new Intl.DateTimeFormat(undefined, { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }
}
