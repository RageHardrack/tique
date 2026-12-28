import { createPinia, setActivePinia } from 'pinia';

import type { DOMWrapper, VueWrapper } from '@vue/test-utils';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AccountsView from './AccountsView.vue';
import { useAuthStore } from '../store/auth';
import { useAccountStore } from '../store/accounts';
import { ApiClient } from '../../infrastructure/api/api-client';
import type { Account, AccountType } from '../../core/entities/Account';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const uiStubs = {
  AppLayout: { template: '<div><slot /></div>' },
  CreateAccountModal: true,
  ReconcileAccountModal: true,
  UIcon: true,
  UBadge: { template: '<span><slot /></span>' },
  UButton: {
    props: ['disabled', 'loading', 'icon', 'color', 'variant', 'size'],
    emits: ['click'],
    template:
      '<button type="button" :disabled="disabled" :data-loading="String(Boolean(loading))" @click="$emit(\'click\', $event)"><slot /></button>',
  },
};

function account(
  id: string,
  name: string,
  type: AccountType = 'CHECKING',
): Account {
  return {
    id,
    userId: 'u1',
    name,
    type,
    balance: 100,
    currency: 'USD',
    createdAt: '',
    updatedAt: '',
  };
}

const initialAccounts = [
  account('a', 'Cuenta A', 'CHECKING'),
  account('b', 'Cuenta B', 'CHECKING'),
  account('c', 'Cuenta C', 'SAVINGS'),
];

function accountsFixture(): Account[] {
  return initialAccounts.map((item) => ({ ...item }));
}

let pinia: ReturnType<typeof createPinia>;

function mountView(): VueWrapper {
  return mount(AccountsView, {
    global: { plugins: [pinia], stubs: uiStubs },
  });
}

async function mountLoaded(): Promise<VueWrapper> {
  const wrapper = mountView();
  await flushPromises();
  return wrapper;
}

type FoundButton = Omit<DOMWrapper<HTMLButtonElement>, 'exists'>;

function findButtonByText(
  wrapper: VueWrapper,
  text: string,
): FoundButton | undefined {
  return wrapper
    .findAll<HTMLButtonElement>('button')
    .find((button) => button.text().trim() === text);
}

function findTabButton(
  wrapper: VueWrapper,
  label: string,
): FoundButton | undefined {
  return wrapper
    .findAll<HTMLButtonElement>('button')
    .find((button) => button.text().trim().startsWith(label));
}

function getButton(wrapper: VueWrapper, text: string): FoundButton {
  const found = findButtonByText(wrapper, text);
  if (!found) throw new Error(`Button "${text}" not found`);
  return found;
}

function hasButton(wrapper: VueWrapper, text: string): boolean {
  return Boolean(findButtonByText(wrapper, text));
}

function getTabButton(
  wrapper: VueWrapper,
  label: string,
): FoundButton {
  const found = findTabButton(wrapper, label);
  if (!found) throw new Error(`Tab "${label}" not found`);
  return found;
}

function cardIds(wrapper: VueWrapper): string[] {
  return wrapper
    .findAll('[data-testid="account-card"]')
    .map((card) => card.attributes('data-account-id') ?? '');
}

function moveButton(wrapper: VueWrapper, label: string): FoundButton {
  return wrapper.get<HTMLButtonElement>(`button[aria-label="${label}"]`);
}

describe('AccountsView.vue account reorder (S1, S2)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    pinia = createPinia();
    setActivePinia(pinia);
    vi.clearAllMocks();

    const auth = useAuthStore();
    auth.user = {
      id: 'u1',
      email: 'd@l.local',
      name: 'Daniel',
      role: 'USER',
      createdAt: '',
    };
    auth.accessToken = 'token-1';

    vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
      if (endpoint === '/accounts?userId=u1') return accountsFixture() as never;
      if (endpoint === '/transactions?userId=u1') return [] as never;
      return [] as never;
    });
  });

  it('keeps filtering accounts by type outside reorder mode', async () => {
    const wrapper = await mountLoaded();

    await getTabButton(wrapper, 'Ahorros').trigger('click');

    expect(cardIds(wrapper)).toEqual(['c']);
    expect(hasButton(wrapper, 'Reordenar')).toBe(false);
  });

  it('shows Reordenar only in the Todas tab (S1)', async () => {
    const wrapper = await mountLoaded();

    expect(hasButton(wrapper, 'Reordenar')).toBe(true);

    await getTabButton(wrapper, 'Corrientes').trigger('click');
    expect(hasButton(wrapper, 'Reordenar')).toBe(false);

    await getTabButton(wrapper, 'Todas').trigger('click');
    expect(hasButton(wrapper, 'Reordenar')).toBe(true);
  });

  it('moves cards with the up/down buttons and disables the boundaries (S2)', async () => {
    const wrapper = await mountLoaded();
    await getButton(wrapper, 'Reordenar').trigger('click');

    expect(cardIds(wrapper)).toEqual(['a', 'b', 'c']);
    expect(
      moveButton(wrapper, 'Subir Cuenta A').attributes('disabled'),
    ).toBeDefined();
    expect(
      moveButton(wrapper, 'Bajar Cuenta A').attributes('disabled'),
    ).toBeUndefined();
    expect(
      moveButton(wrapper, 'Subir Cuenta C').attributes('disabled'),
    ).toBeUndefined();
    expect(
      moveButton(wrapper, 'Bajar Cuenta C').attributes('disabled'),
    ).toBeDefined();

    await moveButton(wrapper, 'Bajar Cuenta A').trigger('click');
    expect(cardIds(wrapper)).toEqual(['b', 'a', 'c']);

    await moveButton(wrapper, 'Subir Cuenta C').trigger('click');
    expect(cardIds(wrapper)).toEqual(['b', 'c', 'a']);
    expect(
      moveButton(wrapper, 'Subir Cuenta B').attributes('disabled'),
    ).toBeDefined();
    expect(
      moveButton(wrapper, 'Bajar Cuenta A').attributes('disabled'),
    ).toBeDefined();
  });

  it('makes cards draggable only in reorder mode and reorders on drop (S2)', async () => {
    const wrapper = await mountLoaded();

    expect(
      wrapper
        .findAll('[data-testid="account-card"]')[0]
        .attributes('draggable'),
    ).toBe('false');

    await getButton(wrapper, 'Reordenar').trigger('click');
    const cards = wrapper.findAll('[data-testid="account-card"]');
    expect(cards[0].attributes('draggable')).toBe('true');

    await cards[0].trigger('dragstart');
    await cards[2].trigger('drop');

    expect(cardIds(wrapper)).toEqual(['b', 'c', 'a']);
  });

  it('saves the full id list in the new order and exits the mode (S2)', async () => {
    const ordered = [
      { ...initialAccounts[1] },
      { ...initialAccounts[0] },
      { ...initialAccounts[2] },
    ];
    vi.mocked(ApiClient.put).mockResolvedValueOnce(ordered as never);

    const wrapper = await mountLoaded();
    await getButton(wrapper, 'Reordenar').trigger('click');
    await moveButton(wrapper, 'Bajar Cuenta A').trigger('click');
    await getButton(wrapper, 'Guardar').trigger('click');
    await flushPromises();

    expect(ApiClient.put).toHaveBeenCalledWith('/accounts/order', {
      accountIds: ['b', 'a', 'c'],
    });
    expect(hasButton(wrapper, 'Guardar')).toBe(false);
    expect(hasButton(wrapper, 'Reordenar')).toBe(true);
    expect(cardIds(wrapper)).toEqual(['b', 'a', 'c']);
  });

  it('shows Guardar disabled/loading and keeps the grid instead of the skeleton while saving (S2)', async () => {
    let resolvePut: (value: Account[]) => void = () => {};
    const pending = new Promise<Account[]>((resolve) => {
      resolvePut = resolve;
    });
    vi.mocked(ApiClient.put).mockReturnValueOnce(pending);

    const wrapper = await mountLoaded();
    await getButton(wrapper, 'Reordenar').trigger('click');
    await getButton(wrapper, 'Guardar').trigger('click');

    const guardar = getButton(wrapper, 'Guardar');
    expect(guardar.attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-testid="accounts-skeleton"]').exists()).toBe(
      false,
    );
    expect(cardIds(wrapper)).toEqual(['a', 'b', 'c']);
    expect(useAccountStore().isLoading).toBe(true);

    resolvePut(accountsFixture());
    await flushPromises();

    expect(hasButton(wrapper, 'Reordenar')).toBe(true);
  });

  it('Cancelar restores the previous order without calling the API (S2)', async () => {
    const wrapper = await mountLoaded();
    await getButton(wrapper, 'Reordenar').trigger('click');
    await moveButton(wrapper, 'Bajar Cuenta A').trigger('click');
    expect(cardIds(wrapper)).toEqual(['b', 'a', 'c']);

    await getButton(wrapper, 'Cancelar').trigger('click');

    expect(cardIds(wrapper)).toEqual(['a', 'b', 'c']);
    expect(ApiClient.put).not.toHaveBeenCalled();
    expect(hasButton(wrapper, 'Guardar')).toBe(false);
    expect(hasButton(wrapper, 'Reordenar')).toBe(true);
  });

  it('discards the draft without calling the API when switching tabs (S1)', async () => {
    const wrapper = await mountLoaded();
    await getButton(wrapper, 'Reordenar').trigger('click');
    await moveButton(wrapper, 'Bajar Cuenta A').trigger('click');
    expect(cardIds(wrapper)).toEqual(['b', 'a', 'c']);

    await getTabButton(wrapper, 'Ahorros').trigger('click');
    expect(hasButton(wrapper, 'Reordenar')).toBe(false);
    expect(hasButton(wrapper, 'Guardar')).toBe(false);

    await getTabButton(wrapper, 'Todas').trigger('click');
    expect(hasButton(wrapper, 'Reordenar')).toBe(true);
    expect(cardIds(wrapper)).toEqual(['a', 'b', 'c']);
    expect(ApiClient.put).not.toHaveBeenCalled();
  });

  it('hides edit, delete and conciliar actions while reordering (S2)', async () => {
    const wrapper = await mountLoaded();

    expect(wrapper.find('button[aria-label="Editar cuenta"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('button[aria-label="Eliminar cuenta"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.findAll('button').some((button) =>
        button.text().includes('Conciliar'),
      ),
    ).toBe(true);

    await getButton(wrapper, 'Reordenar').trigger('click');

    expect(wrapper.find('button[aria-label="Editar cuenta"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('button[aria-label="Eliminar cuenta"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.findAll('button').some((button) =>
        button.text().includes('Conciliar'),
      ),
    ).toBe(false);

    await getButton(wrapper, 'Cancelar').trigger('click');
    expect(wrapper.find('button[aria-label="Editar cuenta"]').exists()).toBe(
      true,
    );
  });

  it('restores the previous order and shows the error when saving fails (S2)', async () => {
    vi.mocked(ApiClient.put).mockRejectedValueOnce(
      new Error('No se pudo guardar el orden'),
    );

    const wrapper = await mountLoaded();
    await getButton(wrapper, 'Reordenar').trigger('click');
    await moveButton(wrapper, 'Bajar Cuenta A').trigger('click');
    await getButton(wrapper, 'Guardar').trigger('click');
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toContain(
      'No se pudo guardar el orden',
    );
    expect(cardIds(wrapper)).toEqual(['a', 'b', 'c']);
    expect(wrapper.find('[data-testid="accounts-skeleton"]').exists()).toBe(
      false,
    );
    expect(hasButton(wrapper, 'Reordenar')).toBe(true);
    expect(hasButton(wrapper, 'Guardar')).toBe(false);

    await getButton(wrapper, 'Reordenar').trigger('click');
    expect(hasButton(wrapper, 'Guardar')).toBe(true);
  });
});
