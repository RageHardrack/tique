import { describe, expect, it } from 'vitest';

import { ZonedCalendar } from './ZonedCalendar';

// The instant the month of a Lima user (UTC-5) and a Caracas user (UTC-4)
// disagree on: October 31 at 23:30 in Lima, November 1 at 00:30 in Caracas.
const BOUNDARY_INSTANT = new Date('2026-11-01T04:30:00.000Z');
// A date-only row stored at midday, the way Tique writes past calendar days.
const MIDDAY_DAY_ROW = '2026-10-15T12:00:00.000Z';

describe('ZonedCalendar', () => {
  describe('resolveZone (zone = user.timezone ?? "UTC")', () => {
    it('keeps a valid IANA zone', () => {
      expect(ZonedCalendar.resolveZone('America/Lima')).toBe('America/Lima');
      expect(ZonedCalendar.resolveZone('America/Caracas')).toBe(
        'America/Caracas',
      );
      expect(ZonedCalendar.resolveZone('UTC')).toBe('UTC');
    });

    it('falls back to UTC when the user has no zone', () => {
      expect(ZonedCalendar.resolveZone(null)).toBe('UTC');
      expect(ZonedCalendar.resolveZone(undefined)).toBe('UTC');
    });

    it('falls back to UTC for a value the runtime cannot use', () => {
      expect(ZonedCalendar.resolveZone('not/a-zone')).toBe('UTC');
      expect(ZonedCalendar.resolveZone('+05:00')).toBe('UTC');
      expect(ZonedCalendar.resolveZone('')).toBe('UTC');
    });
  });

  describe('monthKey', () => {
    it('buckets the boundary instant per zone', () => {
      expect(ZonedCalendar.monthKey(BOUNDARY_INSTANT, 'America/Lima')).toEqual({
        year: 2026,
        month: 10,
        key: '2026-10',
      });
      expect(
        ZonedCalendar.monthKey(BOUNDARY_INSTANT, 'America/Caracas'),
      ).toEqual({
        year: 2026,
        month: 11,
        key: '2026-11',
      });
      expect(ZonedCalendar.monthKey(BOUNDARY_INSTANT, null)).toEqual({
        year: 2026,
        month: 11,
        key: '2026-11',
      });
    });

    it('is independent of the machine time zone', () => {
      expect(
        ZonedCalendar.monthKey(new Date('2026-12-31T23:59:59.999Z'), 'UTC').key,
      ).toBe('2026-12');
      expect(
        ZonedCalendar.monthKey(new Date('2026-01-01T00:00:00.000Z'), 'UTC').key,
      ).toBe('2026-01');
    });
  });

  describe('monthWindow (half-open, local midnights)', () => {
    it('starts at day 1 of the zone month and ends at day 1 of the next month', () => {
      const october = ZonedCalendar.monthWindow(2026, 10, 'America/Lima');
      expect(october.start.toISOString()).toBe('2026-10-01T05:00:00.000Z');
      expect(october.end.toISOString()).toBe('2026-11-01T05:00:00.000Z');

      const november = ZonedCalendar.monthWindow(2026, 11, 'America/Lima');
      expect(november.start.toISOString()).toBe('2026-11-01T05:00:00.000Z');
      expect(november.end.toISOString()).toBe('2026-12-01T05:00:00.000Z');
    });

    it('uses the zone offset instead of UTC midnight', () => {
      const november = ZonedCalendar.monthWindow(2026, 11, 'America/Caracas');
      expect(november.start.toISOString()).toBe('2026-11-01T04:00:00.000Z');
      expect(november.end.toISOString()).toBe('2026-12-01T04:00:00.000Z');

      const utc = ZonedCalendar.monthWindow(2026, 11, null);
      expect(utc.start.toISOString()).toBe('2026-11-01T00:00:00.000Z');
      expect(utc.end.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    });

    it('wraps the month and year like a calendar window', () => {
      const december = ZonedCalendar.monthWindow(2026, 12, 'America/Lima');
      expect(december.start.toISOString()).toBe('2026-12-01T05:00:00.000Z');
      expect(december.end.toISOString()).toBe('2027-01-01T05:00:00.000Z');

      const january = ZonedCalendar.monthWindow(2026, 1, 'America/Lima');
      expect(january.start.toISOString()).toBe('2026-01-01T05:00:00.000Z');
      expect(january.end.toISOString()).toBe('2026-02-01T05:00:00.000Z');
    });

    it('honours a daylight-saving offset inside the zone', () => {
      // New York moves to UTC-4 on 2026-03-08 and to UTC-5 on 2026-11-01.
      const march = ZonedCalendar.monthWindow(2026, 3, 'America/New_York');
      expect(march.start.toISOString()).toBe('2026-03-01T05:00:00.000Z');
      expect(march.end.toISOString()).toBe('2026-04-01T04:00:00.000Z');

      const november = ZonedCalendar.monthWindow(2026, 11, 'America/New_York');
      expect(november.start.toISOString()).toBe('2026-11-01T04:00:00.000Z');
      expect(november.end.toISOString()).toBe('2026-12-01T05:00:00.000Z');
    });
  });

  describe('dayKey', () => {
    it('reads the calendar day of the instant in the zone', () => {
      expect(ZonedCalendar.dayKey(BOUNDARY_INSTANT, 'America/Lima')).toBe(
        '2026-10-31',
      );
      expect(ZonedCalendar.dayKey(BOUNDARY_INSTANT, 'America/Caracas')).toBe(
        '2026-11-01',
      );
      expect(ZonedCalendar.dayKey(BOUNDARY_INSTANT, null)).toBe('2026-11-01');
    });

    it('keeps a date-only row stored at 12:00Z on its day in Lima, Caracas and UTC', () => {
      expect(ZonedCalendar.dayKey(MIDDAY_DAY_ROW, 'America/Lima')).toBe(
        '2026-10-15',
      );
      expect(ZonedCalendar.dayKey(MIDDAY_DAY_ROW, 'America/Caracas')).toBe(
        '2026-10-15',
      );
      expect(ZonedCalendar.dayKey(MIDDAY_DAY_ROW, 'UTC')).toBe('2026-10-15');
      expect(ZonedCalendar.dayKey(MIDDAY_DAY_ROW, null)).toBe('2026-10-15');
    });

    it('accepts a Date and a bare calendar day', () => {
      expect(
        ZonedCalendar.dayKey(new Date('2026-10-15T12:00:00.000Z'), 'UTC'),
      ).toBe('2026-10-15');
      expect(ZonedCalendar.dayKey('2026-10-15', 'America/Lima')).toBe(
        '2026-10-15',
      );
    });

    it('returns an empty key for an invalid date', () => {
      expect(ZonedCalendar.dayKey('not-a-date', 'UTC')).toBe('');
    });
  });

  describe('dayNumber', () => {
    it('counts calendar days in the zone for exact day arithmetic', () => {
      expect(ZonedCalendar.dayNumber(BOUNDARY_INSTANT, 'America/Lima')).toBe(
        ZonedCalendar.dayNumber('2026-10-31', 'America/Lima'),
      );
      expect(ZonedCalendar.dayNumber(BOUNDARY_INSTANT, 'America/Caracas')).toBe(
        ZonedCalendar.dayNumber('2026-11-01', 'America/Caracas'),
      );
      expect(
        ZonedCalendar.dayNumber('2026-11-01', 'America/Caracas') -
          ZonedCalendar.dayNumber(BOUNDARY_INSTANT, 'America/Lima'),
      ).toBe(1);
    });

    it('crosses a month, a year and a DST change by whole days', () => {
      expect(
        ZonedCalendar.dayNumber('2027-01-01', 'UTC') -
          ZonedCalendar.dayNumber('2026-12-31', 'UTC'),
      ).toBe(1);
      expect(
        ZonedCalendar.dayNumber('2026-03-09', 'America/New_York') -
          ZonedCalendar.dayNumber('2026-03-07', 'America/New_York'),
      ).toBe(2);
    });

    it('is NaN for an invalid date', () => {
      expect(Number.isNaN(ZonedCalendar.dayNumber('not-a-date', 'UTC'))).toBe(
        true,
      );
    });
  });

  describe('formatDayKey', () => {
    it('formats a calendar day without shifting it in any machine zone', () => {
      expect(ZonedCalendar.formatDayKey('2026-08-01', 'D MMM YYYY')).toBe(
        '1 ago 2026',
      );
      expect(ZonedCalendar.formatDayKey('2026-12-31', 'D MMM YYYY')).toBe(
        '31 dic 2026',
      );
    });
  });
});
