export type UserRole = 'ADMIN' | 'USER';

export interface User {
  id: string;
  email: string;
  name?: string | null;
  role: UserRole;
  isActive?: boolean;
  taxProfileEnabled?: boolean;
  taxCountry?: string;
  taxRuc?: string | null;
  /**
   * IANA time zone of the user (`America/Caracas`), or `null` while it is still
   * unset. It is optional because a payload from an older API does not carry it
   * (S3).
   */
  timezone?: string | null;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

