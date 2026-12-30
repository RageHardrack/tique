import type { User } from '../entities/User';
import { ApiClient } from '../../infrastructure/api/api-client';

/**
 * Zones offered when `Intl.supportedValuesOf` is unavailable (older Safari).
 * Every entry is a real IANA id, so anything picked here is accepted by the
 * API too.
 */
const FALLBACK_ZONES = [
  'UTC',
  'America/Lima',
  'America/Caracas',
  'America/Bogota',
  'America/Mexico_City',
  'America/New_York',
  'America/Sao_Paulo',
  'Europe/Madrid',
  'Europe/London',
  'Asia/Tokyo',
];

interface IntlWithSupportedValues {
  supportedValuesOf?: (key: 'timeZone') => string[];
}

/**
 * The IANA zone of the current session user (S3): detecting what the browser
 * reports, deciding whether login may store it, and the list the Perfil screen
 * offers. No Vue here, so every rule is testable on its own.
 */
export class TimezoneService {
  /**
   * Whether a value is an IANA time zone id the API accepts. Same rule as
   * Guilliman (`isIanaTimezone`): `Intl` is the authority and a raw UTC offset
   * (`+05:00`) is refused, because it is not a zone a person picks.
   */
  static isIanaTimezone(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    if (value.length === 0) return false;
    if (value.startsWith('+') || value.startsWith('-')) return false;

    try {
      new Intl.DateTimeFormat(undefined, { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * The IANA zone the browser reports, or `null` when it reports nothing
   * usable (empty, a raw offset, or `Intl` unavailable).
   */
  static detectBrowserTimezone(): string | null {
    try {
      const detected = new Intl.DateTimeFormat().resolvedOptions().timeZone;
      return this.isIanaTimezone(detected) ? detected : null;
    } catch {
      return null;
    }
  }

  /**
   * Whether login may store the detected zone: only when the user still has
   * none, so a zone the user chose is never overwritten (S3). A missing
   * `timezone` (a payload from an older API) counts as unknown, not as empty,
   * so it never triggers a write.
   */
  static shouldAdoptDeviceTimezone(
    storedTimezone: string | null | undefined,
    detectedTimezone: string | null,
  ): detectedTimezone is string {
    return storedTimezone === null && this.isIanaTimezone(detectedTimezone);
  }

  /** Every zone the selector offers, in `Intl` order. */
  static listZones(): string[] {
    const intl = Intl as unknown as IntlWithSupportedValues;
    if (typeof intl.supportedValuesOf !== 'function') {
      return [...FALLBACK_ZONES];
    }

    try {
      const zones = intl.supportedValuesOf('timeZone');
      return zones.length > 0 ? zones : [...FALLBACK_ZONES];
    } catch {
      return [...FALLBACK_ZONES];
    }
  }

  /**
   * Keeps a stored or detected zone selectable even when `Intl` does not list
   * it (`UTC`, for instance), so the current value is always visible.
   */
  static includeZones(
    zones: string[],
    ...extra: Array<string | null | undefined>
  ): string[] {
    const result = [...zones];
    for (const zone of extra) {
      if (zone && !result.includes(zone)) {
        result.push(zone);
      }
    }
    return result;
  }

  /**
   * The zones matching the search box. Every word must appear in the zone id,
   * so `america ca` finds `America/Caracas` and `buenos aires` finds
   * `America/Argentina/Buenos_Aires`.
   */
  static filterZones(zones: string[], query: string): string[] {
    const words = query
      .toLowerCase()
      .split(/[\s_/]+/)
      .filter(Boolean);
    if (words.length === 0) return zones;

    return zones.filter((zone) => {
      const readable = zone.toLowerCase().replace(/_/g, ' ');
      return words.every((word) => readable.includes(word));
    });
  }

  /** Stores the zone of the session user through `PATCH /users/me` (S3). */
  static async save(
    timezone: string | null,
    token?: string | null,
  ): Promise<User> {
    return ApiClient.patch<User>('/users/me', { timezone }, token);
  }
}
