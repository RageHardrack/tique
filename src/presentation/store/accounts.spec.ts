import { createPinia, setActivePinia } from 'pinia';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAccountStore } from './accounts';
import type { Account } from '../../core/entities/Account';
import { ApiClient } from '../../infrastructure/api/api-client';

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

function account(id: string, sortOrder: number): Account {
  return {
    id,
    userId: 'user-1',
    name: `Cuenta ${id}`,
    type: 'CHECKING',
    balance: 100,
    currency: 'USD',
    sortOrder,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('useAccountStore account order (S5, S7)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('applies the new order optimistically and replaces accounts with the API response', async () => {
    const initial = [account('a', 0), account('b', 1), account('c', 2)];
    const orderedIds = ['c', 'a', 'b'];
    const response = [account('c', 0), account('a', 1), account('b', 2)];

    let resolvePut: (value: Account[]) => void = () => {};
    const pending = new Promise<Account[]>((resolve) => {
      resolvePut = resolve;
    });
    vi.mocked(ApiClient.put).mockReturnValueOnce(pending);

    const store = useAccountStore();
    store.accounts = [...initial];

    const reorder = store.reorderAccounts(orderedIds);

    // Optimistic update is visible before the API resolves.
    expect(store.accounts.map((acc) => acc.id)).toEqual(orderedIds);
    expect(store.isLoading).toBe(true);
    expect(ApiClient.put).toHaveBeenCalledWith('/accounts/order', {
      accountIds: orderedIds,
    });

    resolvePut(response);
    await reorder;

    expect(store.accounts).toEqual(response);
    expect(store.error).toBeNull();
    expect(store.isLoading).toBe(false);
  });

  it('restores the previous order, sets error and rethrows when the API fails', async () => {
    const initial = [account('a', 0), account('b', 1), account('c', 2)];

    let rejectPut: (reason: Error) => void = () => {};
    const pending = new Promise<Account[]>((_resolve, reject) => {
      rejectPut = reject;
    });
    vi.mocked(ApiClient.put).mockReturnValueOnce(pending);

    const store = useAccountStore();
    store.accounts = [...initial];

    const reorder = store.reorderAccounts(['c', 'b', 'a']);

    // Optimistic update before the failure arrives.
    expect(store.accounts.map((acc) => acc.id)).toEqual(['c', 'b', 'a']);

    rejectPut(new Error('No se pudo guardar el orden'));

    await expect(reorder).rejects.toThrow('No se pudo guardar el orden');
    expect(store.accounts.map((acc) => acc.id)).toEqual(['a', 'b', 'c']);
    expect(store.error).toBe('No se pudo guardar el orden');
    expect(store.isLoading).toBe(false);
  });

  it('appends a new account at the end instead of prepending it', async () => {
    const existing = account('a', 0);
    const created = account('new', 1);
    vi.mocked(ApiClient.post).mockResolvedValueOnce(created);

    const store = useAccountStore();
    store.accounts = [existing];

    await store.createAccount({
      userId: 'user-1',
      name: 'Cuenta new',
      type: 'CHECKING',
      balance: 100,
      currency: 'USD',
    });

    expect(store.accounts.map((acc) => acc.id)).toEqual(['a', 'new']);
  });
});
