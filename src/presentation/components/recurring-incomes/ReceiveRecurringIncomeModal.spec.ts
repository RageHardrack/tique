import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

import ReceiveRecurringIncomeModal from './ReceiveRecurringIncomeModal.vue';
import { DateFormatter } from '../../../core/services/DateFormatter';
import type { Account } from '../../../core/entities/Account';
import type { RecurringIncome } from '../../../core/entities/RecurringIncome';

const accounts: Account[] = [
  {
    id: 'acc-1',
    userId: 'u1',
    name: 'Cuenta Sueldo',
    type: 'CHECKING',
    balance: 100,
    currency: 'PEN',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'acc-2',
    userId: 'u1',
    name: 'Ahorros',
    type: 'SAVINGS',
    balance: 500,
    currency: 'PEN',
    createdAt: '',
    updatedAt: '',
  },
];

const income: RecurringIncome = {
  id: 'ri-1',
  userId: 'u1',
  accountId: 'acc-1',
  categoryId: 'cat-income',
  name: 'Sueldo',
  amount: 1000,
  isEstimated: false,
  currency: 'PEN',
  frequency: 'MONTHLY',
  customIntervalDays: null,
  nextDueDate: '2026-12-01',
  isActive: true,
  createdAt: '',
  updatedAt: '',
};

function byTestId(id: string) {
  return document.body.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
}

function click(el: Element | null | undefined) {
  (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

function setInput(id: string, value: string) {
  const el = byTestId(id) as HTMLInputElement | null;
  if (!el) throw new Error(`missing input ${id}`);
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

async function settle() {
  for (let i = 0; i < 4; i += 1) await nextTick();
}

function mountModal(row: RecurringIncome | null = income) {
  return mount(ReceiveRecurringIncomeModal, {
    props: { open: true, income: row, accounts },
    attachTo: document.body,
  });
}

describe('ReceiveRecurringIncomeModal.vue', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
  });

  it('confirms the receipt with the row defaults', async () => {
    const wrapper = mountModal();
    await settle();

    expect(document.body.textContent).toContain('Registrar cobro');
    expect(document.body.textContent).toContain('Sueldo');
    expect((byTestId('receive-income-amount') as HTMLInputElement).value).toBe('1000');
    expect((byTestId('receive-income-note') as HTMLInputElement).value).toBe(
      'Cobro recurrente: Sueldo',
    );
    expect((byTestId('receive-income-date') as HTMLInputElement).value).toBe(
      DateFormatter.toInputDate(),
    );

    click(byTestId('receive-income-submit'));
    await settle();

    const payload = wrapper.emitted('receive')?.[0]?.[0] as Record<string, unknown>;
    expect(payload).toEqual(
      expect.objectContaining({
        id: 'ri-1',
        receivedAmount: 1000,
        accountId: 'acc-1',
        note: 'Cobro recurrente: Sueldo',
      }),
    );
    expect(payload.receiptDate).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(String(payload.receiptDate).slice(0, 10)).toBe(
      DateFormatter.toInputDate(),
    );
  });

  it('sends the overridden account, amount and date', async () => {
    const wrapper = mountModal();
    await settle();

    click(byTestId('receive-income-account-acc-2'));
    setInput('receive-income-amount', '950');
    setInput('receive-income-date', '2026-12-03');
    await settle();
    click(byTestId('receive-income-submit'));
    await settle();

    expect(wrapper.emitted('receive')?.[0]?.[0]).toEqual(
      expect.objectContaining({
        id: 'ri-1',
        accountId: 'acc-2',
        receivedAmount: 950,
      }),
    );
    expect(
      (wrapper.emitted('receive')![0][0] as { receiptDate: string }).receiptDate,
    ).toBe(DateFormatter.toIsoString('2026-12-03'));
  });

  it('rejects a non-positive received amount without emitting', async () => {
    const wrapper = mountModal();
    await settle();

    setInput('receive-income-amount', '0');
    await settle();
    click(byTestId('receive-income-submit'));
    await settle();

    expect(byTestId('receive-income-errors')?.textContent).toContain(
      'El monto recibido debe ser mayor a 0.',
    );
    expect(wrapper.emitted('receive')).toBeUndefined();
  });
});
