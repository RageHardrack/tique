/**
 * S7: every SUNAT feature added by the regime/history slice is active only
 * when the user's SUNAT profile is enabled for Peru. This is the single rule
 * shared by the modals, the TaxView and the tax store.
 */
export interface SunatProfileLike {
  taxProfileEnabled?: boolean | null;
  taxCountry?: string | null;
}

export class SunatProfilePolicy {
  static isActive(profile?: SunatProfileLike | null): boolean {
    return profile?.taxProfileEnabled === true && profile?.taxCountry === 'PE';
  }
}
