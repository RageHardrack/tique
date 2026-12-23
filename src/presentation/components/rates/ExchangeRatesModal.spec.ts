import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ExchangeRatesModal from './ExchangeRatesModal.vue';
import { useAuthStore } from '../../store/auth';
import { useExchangeRateStore } from '../../store/exchange-rates';

const SYNC_FORBIDDEN_MESSAGE =
  'Solo un administrador puede sincronizar las tasas.';

function findButton(label: string): HTMLButtonElement | undefined {
  return Array.from(document.body.querySelectorAll('button')).find((button) =>
    (button.textContent ?? '').includes(label),
  );
}

function bodyText(): string {
  return document.body.textContent ?? '';
}

function click(el: Element): void {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

function mountModal(role: 'ADMIN' | 'USER', accessToken = 'session-token') {
  const pinia = createPinia();
  setActivePinia(pinia);

  const authStore = useAuthStore();
  authStore.user = {
    id: 'u-1',
    email: `${role.toLowerCase()}@lascar.dev`,
    name: role,
    role,
    createdAt: '',
  };
  authStore.accessToken = accessToken;

  const wrapper = mount(ExchangeRatesModal, {
    props: { open: true },
    attachTo: document.body,
    global: { plugins: [pinia] },
  });

  return { wrapper, rateStore: useExchangeRateStore() };
}

describe('ExchangeRatesModal.vue - admin-only sync (AUTH-13)', () => {
  let wrapper: ReturnType<typeof mountModal>['wrapper'] | null = null;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    vi.restoreAllMocks();
  });

  it('shows the sync action to an ADMIN and triggers POST /exchange-rates/sync with the session token', async () => {
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({}),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          baseCurrency: 'USD',
          rates: { USD: 1, PEN: 3.356, VES: 900 },
          sources: { USD: 'FIXED', PEN: 'SUNAT', VES: 'BCV' },
          lastUpdated: '2026-08-29T20:00:00.000Z',
        }),
      } as Response);

    ({ wrapper } = mountModal('ADMIN'));
    await nextTick();

    const syncButton = findButton('Sincronizar ahora');
    expect(syncButton).toBeDefined();

    click(syncButton as HTMLElement);
    await flushPromises();

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/exchange-rates/sync');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer session-token',
    );
  });

  it('lets a USER read the official rates without the sync control', async () => {
    ({ wrapper } = mountModal('USER'));
    await nextTick();

    expect(bodyText()).toContain('Sol peruano');
    expect(bodyText()).toContain('Bolívar venezolano');
    expect(findButton('Sincronizar ahora')).toBeUndefined();
  });

  it('shows a short Spanish message when a sync answers 403 and does not retry', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ message: 'Forbidden resource', statusCode: 403 }),
    } as Response);

    ({ wrapper } = mountModal('ADMIN'));
    await nextTick();

    const syncButton = findButton('Sincronizar ahora');
    expect(syncButton).toBeDefined();

    click(syncButton as HTMLElement);
    await flushPromises();

    expect(bodyText()).toContain(SYNC_FORBIDDEN_MESSAGE);
    expect(bodyText()).not.toContain('Forbidden resource');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps saving the modal rates and closing it (previous behavior)', async () => {
    ({ wrapper } = mountModal('USER'));
    await nextTick();

    const saveButton = findButton('Guardar Tasas');
    expect(saveButton).toBeDefined();

    click(saveButton as HTMLElement);
    await nextTick();

    expect(wrapper?.emitted('update:open')?.at(-1)).toEqual([false]);
  });
});
