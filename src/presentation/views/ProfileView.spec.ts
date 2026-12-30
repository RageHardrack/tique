import { createPinia, setActivePinia } from 'pinia';

import type { VueWrapper } from '@vue/test-utils';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ProfileView from './ProfileView.vue';
import { useAuthStore } from '../store/auth';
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

const layoutStub = { template: '<div><slot /></div>' };

const INVALID_ZONE_MESSAGE =
  'La zona horaria no es válida. Usa un identificador IANA, por ejemplo "America/Lima".';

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

let pinia: ReturnType<typeof createPinia>;
let authStore: ReturnType<typeof useAuthStore>;

function mountView(): VueWrapper {
  return mount(ProfileView, {
    global: {
      plugins: [pinia],
      stubs: { AppLayout: layoutStub, UIcon: true },
    },
  });
}

function selectedOption(wrapper: VueWrapper) {
  return wrapper.find('[data-testid="timezone-option"][aria-selected="true"]');
}

describe('ProfileView.vue (S3)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    pinia = createPinia();
    setActivePinia(pinia);

    authStore = useAuthStore();
    authStore.accessToken = 'jwt-1';
    authStore.user = profile('America/Lima');
  });

  it('shows the name and email read-only with the current zone preselected', () => {
    const wrapper = mountView();

    expect(wrapper.find('[data-testid="profile-name"]').text()).toBe('Mamá');
    expect(wrapper.find('[data-testid="profile-email"]').text()).toBe(
      'mama@lascar.dev',
    );
    expect(wrapper.find('input#profile-name-input').exists()).toBe(false);
    expect(selectedOption(wrapper).text()).toContain('America/Lima');
  });

  it('explains what the zone decides and where taxes always stand (S3)', () => {
    const wrapper = mountView();
    const explanation = wrapper.find('[data-testid="timezone-explanation"]');

    expect(explanation.text()).toContain('día y mes');
    expect(explanation.text()).toContain(
      'los impuestos siempre usan el calendario de Lima',
    );
  });

  it('filters the zone list as the user types', async () => {
    const wrapper = mountView();

    await wrapper.find('[data-testid="timezone-search"]').setValue('caracas');

    const options = wrapper.findAll('[data-testid="timezone-option"]');
    expect(options).toHaveLength(1);
    expect(options[0].text()).toContain('America/Caracas');
  });

  it('saves the chosen zone through the API and confirms it in Spanish', async () => {
    vi.mocked(ApiClient.patch).mockResolvedValueOnce(
      profile('America/Caracas'),
    );

    const wrapper = mountView();

    await wrapper.find('[data-testid="timezone-search"]').setValue('caracas');
    await wrapper.find('[data-testid="timezone-option"]').trigger('click');
    await wrapper.find('[data-testid="save-timezone-btn"]').trigger('click');
    await flushPromises();

    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/users/me',
      { timezone: 'America/Caracas' },
      'jwt-1',
    );
    expect(wrapper.find('[data-testid="profile-success"]').text()).toContain(
      'Zona horaria actualizada',
    );
    expect(authStore.user?.timezone).toBe('America/Caracas');
  });

  it('shows the API message when the change is refused and keeps the previous zone', async () => {
    vi.mocked(ApiClient.patch).mockRejectedValueOnce(
      new Error(INVALID_ZONE_MESSAGE),
    );

    const wrapper = mountView();

    await wrapper.find('[data-testid="timezone-search"]').setValue('caracas');
    await wrapper.find('[data-testid="timezone-option"]').trigger('click');
    await wrapper.find('[data-testid="save-timezone-btn"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="profile-error"]').text()).toContain(
      INVALID_ZONE_MESSAGE,
    );
    expect(wrapper.find('[data-testid="profile-success"]').exists()).toBe(
      false,
    );
    expect(authStore.user?.timezone).toBe('America/Lima');
  });

  it('selects the zone of this device when asked to', async () => {
    vi.spyOn(TimezoneService, 'detectBrowserTimezone').mockReturnValue(
      'America/Caracas',
    );
    vi.mocked(ApiClient.patch).mockResolvedValueOnce(
      profile('America/Caracas'),
    );

    const wrapper = mountView();

    await wrapper
      .find('[data-testid="use-device-timezone-btn"]')
      .trigger('click');

    expect(selectedOption(wrapper).text()).toContain('America/Caracas');

    await wrapper.find('[data-testid="save-timezone-btn"]').trigger('click');
    await flushPromises();

    expect(ApiClient.patch).toHaveBeenCalledWith(
      '/users/me',
      { timezone: 'America/Caracas' },
      'jwt-1',
    );
  });

  it('disables the device action when the browser reports no usable zone', () => {
    vi.spyOn(TimezoneService, 'detectBrowserTimezone').mockReturnValue(null);

    const wrapper = mountView();
    const button = wrapper.find('[data-testid="use-device-timezone-btn"]');

    expect(button.attributes('disabled')).toBeDefined();
  });

  it('shows the autodetect failure of a previous session without hiding the current zone', () => {
    authStore.timezoneError =
      'No se pudo guardar la zona horaria de este dispositivo. Se reintentará en tu próximo inicio de sesión.';

    const wrapper = mountView();

    expect(wrapper.find('[data-testid="profile-notice"]').text()).toContain(
      'No se pudo guardar la zona horaria',
    );
    expect(selectedOption(wrapper).text()).toContain('America/Lima');
  });
});
