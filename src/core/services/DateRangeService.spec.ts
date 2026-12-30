import { describe, expect, it } from 'vitest';

import { DateRangeService } from './DateRangeService';

// 2026-11-01T04:30Z is October 31 at 23:30 in Lima and November 1 at 00:30 in
// Caracas: the instant both users must disagree about.
const BOUNDARY_INSTANT = new Date('2026-11-01T04:30:00.000Z');

describe('DateRangeService - Time Window Calculations', () => {
  // Reference date: 2026-08-25, an instant so every assertion is machine-zone
  // independent.
  const refDate = new Date('2026-08-25T12:00:00.000Z');

  it('should calculate monthly range for current month', () => {
    const range = DateRangeService.calculateRange(
      'MONTHLY',
      undefined,
      undefined,
      refDate,
      'UTC',
    );
    expect(range.startDay).toBe('2026-08-01');
    expect(range.endDay).toBe('2026-08-31');
    expect(range.formattedRange).toBe('1 ago 2026 - 31 ago 2026');
    expect(range.label).toBe('Mensual (Este Mes)');
  });

  it('should calculate bi-monthly range (2 months)', () => {
    const range = DateRangeService.calculateRange(
      'BI_MONTHLY',
      undefined,
      undefined,
      refDate,
      'UTC',
    );
    expect(range.startDay).toBe('2026-07-01');
    expect(range.endDay).toBe('2026-08-31');
    expect(range.label).toBe('Bimestral (2 Meses)');
  });

  it('should calculate quarterly range (3 months / quarter)', () => {
    const range = DateRangeService.calculateRange(
      'QUARTERLY',
      undefined,
      undefined,
      refDate,
      'UTC',
    );
    expect(range.startDay).toBe('2026-06-01');
    expect(range.endDay).toBe('2026-08-31');
    expect(range.label).toBe('Trimestral (Cuarto de Año)');
  });

  it('should calculate semi-annual range (6 months)', () => {
    const range = DateRangeService.calculateRange(
      'SEMI_ANNUAL',
      undefined,
      undefined,
      refDate,
      'UTC',
    );
    expect(range.startDay).toBe('2026-03-01');
    expect(range.endDay).toBe('2026-08-31');
    expect(range.label).toBe('Semestral (6 Meses)');
  });

  it('should calculate full year range', () => {
    const range = DateRangeService.calculateRange(
      'FULL_YEAR',
      undefined,
      undefined,
      refDate,
      'UTC',
    );
    expect(range.startDay).toBe('2026-01-01');
    expect(range.endDay).toBe('2026-12-31');
    expect(range.label).toBe('Año Completo (2026)');
  });

  it('should format custom date range correctly', () => {
    const range = DateRangeService.calculateRange(
      'CUSTOM',
      '2026-05-10',
      '2026-06-20',
      refDate,
      'UTC',
    );
    expect(range.startDay).toBe('2026-05-10');
    expect(range.endDay).toBe('2026-06-20');
    expect(range.startDate.toISOString()).toBe('2026-05-10T00:00:00.000Z');
    expect(range.endDate.toISOString()).toBe('2026-06-20T00:00:00.000Z');
    expect(range.label).toBe('Rango Personalizado');
  });

  it('should format toInputDateString as YYYY-MM-DD in the given zone', () => {
    expect(
      DateRangeService.toInputDateString(
        new Date('2026-08-05T12:00:00.000Z'),
        'UTC',
      ),
    ).toBe('2026-08-05');
    expect(
      DateRangeService.toInputDateString(
        new Date('2026-08-05T23:30:00.000Z'),
        'Asia/Tokyo',
      ),
    ).toBe('2026-08-06');
    expect(
      DateRangeService.toInputDateString(
        new Date('2026-08-05T02:00:00.000Z'),
        'America/Lima',
      ),
    ).toBe('2026-08-04');
    expect(
      DateRangeService.toInputDateString('2026-08-05', 'America/Lima'),
    ).toBe('2026-08-05');
  });

  describe('ranges in the session user zone (S1)', () => {
    it('opens the month at local midnight of the user zone', () => {
      const lima = DateRangeService.calculateRange(
        'MONTHLY',
        undefined,
        undefined,
        BOUNDARY_INSTANT,
        'America/Lima',
      );
      expect(lima.startDay).toBe('2026-10-01');
      expect(lima.endDay).toBe('2026-10-31');
      expect(lima.startDate.toISOString()).toBe('2026-10-01T05:00:00.000Z');
      expect(lima.endDate.toISOString()).toBe('2026-10-31T05:00:00.000Z');
      expect(lima.formattedRange).toBe('1 oct 2026 - 31 oct 2026');

      const caracas = DateRangeService.calculateRange(
        'MONTHLY',
        undefined,
        undefined,
        BOUNDARY_INSTANT,
        'America/Caracas',
      );
      expect(caracas.startDay).toBe('2026-11-01');
      expect(caracas.endDay).toBe('2026-11-30');
      expect(caracas.startDate.toISOString()).toBe('2026-11-01T04:00:00.000Z');

      const withoutZone = DateRangeService.calculateRange(
        'MONTHLY',
        undefined,
        undefined,
        BOUNDARY_INSTANT,
      );
      expect(withoutZone.startDay).toBe('2026-11-01');
      expect(withoutZone.endDay).toBe('2026-11-30');
    });

    it('counts a multi-month range from the user zone month', () => {
      const quarterly = DateRangeService.calculateRange(
        'QUARTERLY',
        undefined,
        undefined,
        BOUNDARY_INSTANT,
        'America/Lima',
      );
      expect(quarterly.startDay).toBe('2026-08-01');
      expect(quarterly.endDay).toBe('2026-10-31');

      // 2027-01-01T02:00Z is still December 31 in Lima, so it is 2026.
      const fullYear = DateRangeService.calculateRange(
        'FULL_YEAR',
        undefined,
        undefined,
        new Date('2027-01-01T02:00:00.000Z'),
        'America/Lima',
      );
      expect(fullYear.startDay).toBe('2026-01-01');
      expect(fullYear.endDay).toBe('2026-12-31');
      expect(fullYear.label).toBe('Año Completo (2026)');
    });

    it('opens a custom range at local midnight of the user zone', () => {
      const range = DateRangeService.calculateRange(
        'CUSTOM',
        '2026-06-01',
        '2026-08-25',
        BOUNDARY_INSTANT,
        'America/Lima',
      );
      expect(range.startDay).toBe('2026-06-01');
      expect(range.endDay).toBe('2026-08-25');
      expect(range.startDate.toISOString()).toBe('2026-06-01T05:00:00.000Z');
      expect(range.endDate.toISOString()).toBe('2026-08-25T05:00:00.000Z');
    });
  });

  describe('containsDate in the session user zone (S1)', () => {
    const rangeFor = (timezone: string | null) =>
      DateRangeService.calculateRange(
        'MONTHLY',
        undefined,
        undefined,
        new Date('2026-10-15T12:00:00.000Z'),
        timezone,
      );

    it('keeps the boundary instant in the October range for a Lima user', () => {
      const october = rangeFor('America/Lima');
      expect(
        DateRangeService.containsDate(
          october,
          BOUNDARY_INSTANT,
          'America/Lima',
        ),
      ).toBe(true);
      expect(
        DateRangeService.containsDate(
          october,
          '2026-11-01T05:00:00.000Z',
          'America/Lima',
        ),
      ).toBe(false);
      expect(
        DateRangeService.containsDate(
          october,
          '2026-10-01T04:59:59.999Z',
          'America/Lima',
        ),
      ).toBe(false);
      expect(
        DateRangeService.containsDate(
          october,
          '2026-10-01T05:00:00.000Z',
          'America/Lima',
        ),
      ).toBe(true);
    });

    it('moves the boundary instant to November for a Caracas user', () => {
      const october = rangeFor('America/Caracas');
      expect(
        DateRangeService.containsDate(
          october,
          BOUNDARY_INSTANT,
          'America/Caracas',
        ),
      ).toBe(false);
      expect(
        DateRangeService.containsDate(
          october,
          '2026-11-01T03:59:59.999Z',
          'America/Caracas',
        ),
      ).toBe(true);
    });

    it('keeps a date-only row stored at 12:00Z on its day in Lima, Caracas and UTC', () => {
      for (const zone of ['America/Lima', 'America/Caracas', 'UTC'] as const) {
        const october = rangeFor(zone);
        expect(
          DateRangeService.containsDate(
            october,
            '2026-10-15T12:00:00.000Z',
            zone,
          ),
        ).toBe(true);
        expect(
          DateRangeService.containsDate(
            october,
            '2026-11-01T12:00:00.000Z',
            zone,
          ),
        ).toBe(false);
        expect(DateRangeService.containsDate(october, '2026-10-15', zone)).toBe(
          true,
        );
      }
    });

    it('reads a legacy UTC-midnight row as the previous day west of UTC (L5.5)', () => {
      const october = rangeFor('America/Lima');
      // 2026-10-01T00:00Z is September 30 at 19:00 in Lima.
      expect(
        DateRangeService.containsDate(
          october,
          '2026-10-01T00:00:00.000Z',
          'America/Lima',
        ),
      ).toBe(false);
      expect(
        DateRangeService.containsDate(
          october,
          '2026-10-15T00:00:00.000Z',
          'UTC',
        ),
      ).toBe(true);
    });

    it('rejects an unreadable date', () => {
      expect(
        DateRangeService.containsDate(rangeFor('UTC'), 'not-a-date', 'UTC'),
      ).toBe(false);
    });
  });
});
