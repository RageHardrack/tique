import { computed, ref } from 'vue';

import { defineStore } from 'pinia';

import { ApiClient } from '../../infrastructure/api/api-client';
import type { AuthResponse, User } from '../../core/entities/User';
import { TimezoneService } from '../../core/services/TimezoneService';

const TOKEN_KEY = 'tique_access_token';
const LEGACY_TOKEN_KEY = 'financiapp_access_token';

/** Shown in Perfil when the login autodetect could not reach the API (S3). */
export const TIMEZONE_SAVE_FAILED_NOTICE =
  'No se pudo guardar la zona horaria de este dispositivo. Se reintentará en tu próximo inicio de sesión.';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null);
  const accessToken = ref<string | null>(
    localStorage.getItem(TOKEN_KEY) || localStorage.getItem(LEGACY_TOKEN_KEY),
  );
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  const timezoneError = ref<string | null>(null);

  const isAuthenticated = computed(() => !!accessToken.value && !!user.value);
  const isAdmin = computed(() => user.value?.role === 'ADMIN');

  function setToken(token: string | null) {
    accessToken.value = token;
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.removeItem(LEGACY_TOKEN_KEY);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(LEGACY_TOKEN_KEY);
    }
  }

  /**
   * Stores the browser's IANA zone when the session user has none yet (S3). It
   * runs after login and after a session restore, sends at most one request per
   * session, never overwrites a stored zone, and never blocks the session: a
   * failure is reported in `timezoneError` and retried on a later login.
   */
  async function ensureTimezone(): Promise<void> {
    const current = user.value;
    if (!current || !accessToken.value) return;

    const detected = TimezoneService.detectBrowserTimezone();
    if (
      !TimezoneService.shouldAdoptDeviceTimezone(current.timezone, detected)
    ) {
      return;
    }

    try {
      user.value = await TimezoneService.save(detected, accessToken.value);
      timezoneError.value = null;
    } catch {
      timezoneError.value = TIMEZONE_SAVE_FAILED_NOTICE;
    }
  }

  /** Stores the zone picked on the Perfil screen and adopts the API answer. */
  async function updateTimezone(timezone: string | null): Promise<User> {
    const updated = await TimezoneService.save(timezone, accessToken.value);
    user.value = updated;
    timezoneError.value = null;
    return updated;
  }

  async function login(email: string, password: string): Promise<User> {
    isLoading.value = true;
    error.value = null;
    try {
      const res = await ApiClient.post<AuthResponse>('/auth/login', {
        email,
        password,
      });
      setToken(res.accessToken);
      user.value = res.user;
      await ensureTimezone();
      return user.value ?? res.user;
    } catch (e) {
      error.value = (e as Error).message;
      throw e;
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchMe() {
    if (!accessToken.value) return;
    isLoading.value = true;
    try {
      user.value = await ApiClient.get<User>('/auth/me', accessToken.value);
      await ensureTimezone();
    } catch {
      expireSession();
    } finally {
      isLoading.value = false;
    }
  }

  function clearSession(): void {
    setToken(null);
    user.value = null;
    timezoneError.value = null;
  }

  /**
   * Revokes the session on Guilliman (POST /auth/logout) with the current
   * Bearer token, then clears local state. A failed revoke (network or 401)
   * never blocks the local sign-out.
   */
  async function logout(): Promise<void> {
    const token = accessToken.value;
    if (token) {
      try {
        await ApiClient.post('/auth/logout', {}, token);
      } catch {
        // Still clear local state when the server cannot revoke the token.
      }
    }
    clearSession();
  }

  /**
   * Clears local state only. Used when the API already rejected the token
   * (401) so the logout endpoint is not called again.
   */
  function expireSession(): void {
    clearSession();
  }

  return {
    user,
    accessToken,
    isAuthenticated,
    isAdmin,
    isLoading,
    error,
    timezoneError,
    login,
    fetchMe,
    ensureTimezone,
    updateTimezone,
    logout,
    expireSession,
  };
});
