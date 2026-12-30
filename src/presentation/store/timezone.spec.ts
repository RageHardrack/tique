import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from './auth';
import type { User } from '../../core/entities/User';
import { ApiClient } from '../../infrastructure/api/api-client';
import { TimezoneService } from '../../core/services/TimezoneService';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

function profile(timezone: string | null): User {
  return {
    id: 'user-1',
    email: 'mama@lascar.dev',
    name: 'Mamá',
    role: 'USER',
    timezone,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function authResponse(timezone: string | null) {
  return { accessToken: 'jwt-1', user: profile(timezone) };
}

describe('auth store - timezone autodetect (S3)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('saves the browser zone once on login when the user still has none', async () => {
    vi.spyOn(TimezoneService, 'detectBrowserTimezone').mockReturnValue(
      'America/Caracas',
    );
    vi.mocked(ApiClient.post).mockResolvedValueOnce(authResponse(null));
    vi.mocked(ApiClient.patch).mockResolvedValueOnce(
      profile('America/Caracas'),
    );

    const store = useAuthStore();
    await store.login('mama@lascar.dev', 'secret');

    expect(ApiClient.patch).toHaveBeenCalledTimes(1);
    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/users/me',
      { timezone: 'America/Caracas' },
      'jwt-1',
    );
    expect(store.user?.timezone).toBe('America/Caracas');
    expect(store.isAuthenticated).toBe(true);
    expect(localStorage.getItem('tique_access_token')).toBe('jwt-1');

    // A later call of the same session must not repeat the request.
    await store.ensureTimezone();
    expect(ApiClient.patch).toHaveBeenCalledTimes(1);
  });

  it('never overwrites the zone the user already has', async () => {
    vi.spyOn(TimezoneService, 'detectBrowserTimezone').mockReturnValue(
      'America/Caracas',
    );
    vi.mocked(ApiClient.post).mockResolvedValueOnce(
      authResponse('America/Lima'),
    );

    const store = useAuthStore();
    await store.login('mama@lascar.dev', 'secret');

    expect(ApiClient.patch).not.toHaveBeenCalled();
    expect(store.user?.timezone).toBe('America/Lima');
    expect(store.isAuthenticated).toBe(true);
  });

  it('does not save anything when the browser reports no valid zone', async () => {
    vi.spyOn(TimezoneService, 'detectBrowserTimezone').mockReturnValue(
      '+05:00',
    );
    vi.mocked(ApiClient.post).mockResolvedValueOnce(authResponse(null));

    const store = useAuthStore();
    await store.login('mama@lascar.dev', 'secret');

    expect(ApiClient.patch).not.toHaveBeenCalled();
    expect(store.user?.timezone).toBeNull();
    expect(store.isAuthenticated).toBe(true);
  });

  it('keeps the session when the save fails and retries on the next login', async () => {
    vi.spyOn(TimezoneService, 'detectBrowserTimezone').mockReturnValue(
      'America/Caracas',
    );
    vi.mocked(ApiClient.post)
      .mockResolvedValueOnce(authResponse(null))
      .mockResolvedValueOnce(authResponse(null));
    vi.mocked(ApiClient.patch).mockRejectedValueOnce(
      new Error('Error en la solicitud (Código 502)'),
    );

    const store = useAuthStore();
    await store.login('mama@lascar.dev', 'secret');

    expect(store.isAuthenticated).toBe(true);
    expect(store.user?.timezone).toBeNull();
    expect(store.timezoneError).toContain('No se pudo guardar la zona horaria');

    // The next login finds the user still without a zone, so it tries again.
    vi.mocked(ApiClient.patch).mockResolvedValueOnce(
      profile('America/Caracas'),
    );
    await store.login('mama@lascar.dev', 'secret');

    expect(ApiClient.patch).toHaveBeenCalledTimes(2);
    expect(store.user?.timezone).toBe('America/Caracas');
    expect(store.timezoneError).toBeNull();
  });

  it('saves once when restoring an existing session', async () => {
    localStorage.setItem('tique_access_token', 'jwt-1');
    vi.spyOn(TimezoneService, 'detectBrowserTimezone').mockReturnValue(
      'America/Caracas',
    );
    vi.mocked(ApiClient.get).mockResolvedValueOnce(profile(null));
    vi.mocked(ApiClient.patch).mockResolvedValueOnce(
      profile('America/Caracas'),
    );

    const store = useAuthStore();
    await store.fetchMe();

    expect(ApiClient.get).toHaveBeenCalledWith('/auth/me', 'jwt-1');
    expect(ApiClient.patch).toHaveBeenCalledTimes(1);
    expect(store.user?.timezone).toBe('America/Caracas');
  });
});

describe('auth store - timezone edited from Perfil (S3)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('stores the zone the user picks and replaces the profile with the API answer', async () => {
    vi.mocked(ApiClient.patch).mockResolvedValueOnce(profile('Europe/Madrid'));

    const store = useAuthStore();
    store.accessToken = 'jwt-1';
    store.user = profile('America/Lima');

    await store.updateTimezone('Europe/Madrid');

    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/users/me',
      { timezone: 'Europe/Madrid' },
      'jwt-1',
    );
    expect(store.user?.timezone).toBe('Europe/Madrid');
    expect(store.isAuthenticated).toBe(true);
  });

  it('keeps the previous zone and rethrows the API message when the change fails', async () => {
    vi.mocked(ApiClient.patch).mockRejectedValueOnce(
      new Error(
        'La zona horaria no es válida. Usa un identificador IANA, por ejemplo "America/Lima".',
      ),
    );

    const store = useAuthStore();
    store.accessToken = 'jwt-1';
    store.user = profile('America/Lima');

    await expect(store.updateTimezone('Nowhere/Nothing')).rejects.toThrow(
      'La zona horaria no es válida.',
    );
    expect(store.user?.timezone).toBe('America/Lima');
  });
});
