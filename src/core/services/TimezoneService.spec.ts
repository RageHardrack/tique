import { afterEach, describe, expect, it, vi } from 'vitest';

import { TimezoneService } from './TimezoneService';
import { ApiClient } from '../../infrastructure/api/api-client';

interface IntlLike {
  supportedValuesOf?: (key: 'timeZone') => string[];
}

/** Forces what `Intl.DateTimeFormat().resolvedOptions().timeZone` answers. */
function mockResolvedZone(zone: unknown) {
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function () {
    return {
      resolvedOptions: () => ({ timeZone: zone }),
    } as unknown as Intl.DateTimeFormat;
  });
}

function supportedValuesOf(): IntlLike['supportedValuesOf'] {
  return (Intl as unknown as IntlLike).supportedValuesOf;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TimezoneService.isIanaTimezone (S3)', () => {
  it('accepts the IANA ids a person picks', () => {
    expect(TimezoneService.isIanaTimezone('America/Lima')).toBe(true);
    expect(TimezoneService.isIanaTimezone('America/Caracas')).toBe(true);
    expect(TimezoneService.isIanaTimezone('Europe/Madrid')).toBe(true);
    expect(TimezoneService.isIanaTimezone('UTC')).toBe(true);
  });

  it('refuses raw UTC offsets, empty values and non-strings', () => {
    expect(TimezoneService.isIanaTimezone('+05:00')).toBe(false);
    expect(TimezoneService.isIanaTimezone('-04:00')).toBe(false);
    expect(TimezoneService.isIanaTimezone('+0500')).toBe(false);
    expect(TimezoneService.isIanaTimezone('')).toBe(false);
    expect(TimezoneService.isIanaTimezone('Not/AZone')).toBe(false);
    expect(TimezoneService.isIanaTimezone(null)).toBe(false);
    expect(TimezoneService.isIanaTimezone(undefined)).toBe(false);
    expect(TimezoneService.isIanaTimezone(5)).toBe(false);
  });
});

describe('TimezoneService.detectBrowserTimezone (S3)', () => {
  it('reads the zone the browser reports', () => {
    mockResolvedZone('America/Caracas');

    expect(TimezoneService.detectBrowserTimezone()).toBe('America/Caracas');
  });

  it('uses the real Intl answer when nothing is mocked', () => {
    const reported = Intl.DateTimeFormat().resolvedOptions().timeZone;

    expect(TimezoneService.detectBrowserTimezone()).toBe(reported);
  });

  it('returns null when the browser reports a raw offset, an empty value or nothing', () => {
    mockResolvedZone('+05:00');
    expect(TimezoneService.detectBrowserTimezone()).toBeNull();

    mockResolvedZone('');
    expect(TimezoneService.detectBrowserTimezone()).toBeNull();

    mockResolvedZone(undefined);
    expect(TimezoneService.detectBrowserTimezone()).toBeNull();
  });

  it('returns null when Intl cannot answer at all', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('Intl is not available');
    });

    expect(TimezoneService.detectBrowserTimezone()).toBeNull();
  });
});

describe('TimezoneService.shouldAdoptDeviceTimezone (S3)', () => {
  it('saves the detected zone only when the user has none', () => {
    expect(
      TimezoneService.shouldAdoptDeviceTimezone(null, 'America/Caracas'),
    ).toBe(true);
  });

  it('never overwrites a zone the user already chose', () => {
    expect(
      TimezoneService.shouldAdoptDeviceTimezone(
        'America/Lima',
        'America/Caracas',
      ),
    ).toBe(false);
    expect(
      TimezoneService.shouldAdoptDeviceTimezone('America/Lima', 'America/Lima'),
    ).toBe(false);
  });

  it('never saves without a valid detected zone', () => {
    expect(TimezoneService.shouldAdoptDeviceTimezone(null, null)).toBe(false);
    expect(TimezoneService.shouldAdoptDeviceTimezone(null, '')).toBe(false);
    expect(TimezoneService.shouldAdoptDeviceTimezone(null, '+05:00')).toBe(
      false,
    );
  });
});

describe('TimezoneService.listZones (S3)', () => {
  it('lists every zone Intl supports, each a valid IANA id and without repeats', () => {
    const zones = TimezoneService.listZones();
    const reported = Intl.supportedValuesOf('timeZone');

    expect(zones).toContain('America/Caracas');
    expect(zones).toContain('America/Lima');
    expect(zones).toContain('Europe/Madrid');
    expect(zones).toHaveLength(reported.length);
    expect(new Set(zones).size).toBe(zones.length);
    expect(zones.every((zone) => TimezoneService.isIanaTimezone(zone))).toBe(
      true,
    );
  });

  it('falls back to a small curated list when Intl cannot enumerate zones', () => {
    const original = supportedValuesOf();
    (Intl as unknown as IntlLike).supportedValuesOf = undefined;
    try {
      const zones = TimezoneService.listZones();

      expect(zones).toContain('America/Lima');
      expect(zones).toContain('America/Caracas');
      expect(zones).toContain('UTC');
    } finally {
      (Intl as unknown as IntlLike).supportedValuesOf = original;
    }
  });
});

describe('TimezoneService.includeZones (S3)', () => {
  it('keeps a stored or detected zone selectable even when Intl does not list it', () => {
    expect(
      TimezoneService.includeZones(
        ['America/Lima', 'Europe/Madrid'],
        'UTC',
        null,
        undefined,
        'America/Lima',
      ),
    ).toEqual(['America/Lima', 'Europe/Madrid', 'UTC']);
  });
});

describe('TimezoneService.filterZones (S3)', () => {
  const zones = ['America/Caracas', 'America/Lima', 'Europe/Madrid'];

  it('returns every zone for an empty search', () => {
    expect(TimezoneService.filterZones(zones, '')).toEqual(zones);
    expect(TimezoneService.filterZones(zones, '   ')).toEqual(zones);
  });

  it('matches case-insensitively on the zone id', () => {
    expect(TimezoneService.filterZones(zones, 'caracas')).toEqual([
      'America/Caracas',
    ]);
    expect(TimezoneService.filterZones(zones, 'LIM')).toEqual(['America/Lima']);
  });

  it('matches every word of the search and reads underscores as spaces', () => {
    expect(TimezoneService.filterZones(zones, 'america caracas')).toEqual([
      'America/Caracas',
    ]);
    expect(
      TimezoneService.filterZones(
        ['America/Argentina/Buenos_Aires', 'America/Lima'],
        'buenos aires',
      ),
    ).toEqual(['America/Argentina/Buenos_Aires']);
  });

  it('returns nothing when no zone matches', () => {
    expect(TimezoneService.filterZones(zones, 'atlantis')).toEqual([]);
  });
});

describe('TimezoneService.save (S3)', () => {
  it('patches the session profile with the chosen zone', async () => {
    const patch = vi.spyOn(ApiClient, 'patch').mockResolvedValue({
      id: 'user-1',
      email: 'mama@lascar.dev',
      name: 'Mamá',
      role: 'USER',
      timezone: 'America/Caracas',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    const profile = await TimezoneService.save('America/Caracas', 'jwt-1');

    expect(patch).toHaveBeenCalledWith(
      '/users/me',
      { timezone: 'America/Caracas' },
      'jwt-1',
    );
    expect(profile.timezone).toBe('America/Caracas');
  });

  it('sends the zone the Perfil screen cleared as null too', async () => {
    const patch = vi.spyOn(ApiClient, 'patch').mockResolvedValue({
      id: 'user-1',
      email: 'mama@lascar.dev',
      name: 'Mamá',
      role: 'USER',
      timezone: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    await TimezoneService.save(null, 'jwt-1');

    expect(patch).toHaveBeenCalledWith(
      '/users/me',
      { timezone: null },
      'jwt-1',
    );
  });
});
