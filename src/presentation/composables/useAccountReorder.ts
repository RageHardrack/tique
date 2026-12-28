import { computed, ref } from 'vue';

import type { Account } from '../../core/entities/Account';
import { AccountOrderService } from '../../core/services/AccountOrderService';

export interface AccountReorderStore {
  accounts: Account[];
  reorderAccounts(accountIds: string[]): Promise<Account[]>;
}

/**
 * Draft order and move logic for the "Reordenar" mode (S1, S2). The order math
 * stays in AccountOrderService and persistence goes through the account store.
 */
export function useAccountReorder(store: AccountReorderStore) {
  const isReorderMode = ref(false);
  const isSaving = ref(false);
  const draftIds = ref<string[]>([]);
  const draggedId = ref<string | null>(null);
  const error = ref<string | null>(null);

  const orderedAccounts = computed(() => {
    if (!isReorderMode.value) return store.accounts;
    return AccountOrderService.apply(store.accounts, draftIds.value);
  });

  function indexOf(id: string): number {
    return draftIds.value.indexOf(id);
  }

  function canMoveUp(id: string): boolean {
    return indexOf(id) > 0;
  }

  function canMoveDown(id: string): boolean {
    const index = indexOf(id);
    return index !== -1 && index < draftIds.value.length - 1;
  }

  function start() {
    draftIds.value = store.accounts.map((account) => account.id);
    isReorderMode.value = true;
    draggedId.value = null;
    error.value = null;
  }

  function cancel() {
    isReorderMode.value = false;
    draftIds.value = [];
    draggedId.value = null;
    error.value = null;
  }

  function moveUp(id: string) {
    if (!isReorderMode.value || isSaving.value) return;
    draftIds.value = AccountOrderService.moveUp(draftIds.value, id);
  }

  function moveDown(id: string) {
    if (!isReorderMode.value || isSaving.value) return;
    draftIds.value = AccountOrderService.moveDown(draftIds.value, id);
  }

  function handleDragStart(id: string, event?: DragEvent) {
    if (!isReorderMode.value || isSaving.value) return;
    draggedId.value = id;
    if (event?.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
    }
  }

  function handleDragOver(event?: DragEvent) {
    if (!isReorderMode.value || !draggedId.value) return;
    event?.preventDefault();
  }

  function handleDrop(targetId: string, event?: DragEvent) {
    if (!isReorderMode.value || isSaving.value) return;
    event?.preventDefault();
    const sourceId = draggedId.value;
    draggedId.value = null;
    if (!sourceId || sourceId === targetId) return;
    const fromIndex = indexOf(sourceId);
    const toIndex = indexOf(targetId);
    if (fromIndex === -1 || toIndex === -1) return;
    draftIds.value = AccountOrderService.move(
      draftIds.value,
      fromIndex,
      toIndex,
    );
  }

  function handleDragEnd() {
    draggedId.value = null;
  }

  async function save(): Promise<boolean> {
    if (!isReorderMode.value || isSaving.value) return false;
    const orderedIds = [...draftIds.value];
    isSaving.value = true;
    error.value = null;
    try {
      await store.reorderAccounts(orderedIds);
      isReorderMode.value = false;
      draftIds.value = [];
      draggedId.value = null;
      return true;
    } catch (e) {
      error.value =
        e instanceof Error && e.message
          ? e.message
          : 'No se pudo guardar el orden';
      // The store already rolled back, so leaving the mode shows that order.
      isReorderMode.value = false;
      draftIds.value = [];
      draggedId.value = null;
      return false;
    } finally {
      isSaving.value = false;
    }
  }

  return {
    isReorderMode,
    isSaving,
    error,
    orderedAccounts,
    canMoveUp,
    canMoveDown,
    start,
    cancel,
    save,
    moveUp,
    moveDown,
    handleDragStart,
    handleDragOver,
    handleDrop,
    handleDragEnd,
  };
}
