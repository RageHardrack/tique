import { nextTick } from 'vue';

import { createPinia, setActivePinia } from 'pinia';

import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Account } from '../../../core/entities/Account';
import RecurringIncomeModal from './RecurringIncomeModal.vue';
import type { Category } from '../../../core/entities/Category';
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
];

const categories: Category[] = [
  {
    id: 'cat-income',
    userId: 'u1',
    name: 'Sueldo',
    type: 'INCOME',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-food',
    userId: 'u1',
    name: 'Comida',
    type: 'EXPENSE',
    createdAt: '',
    updatedAt: '',
  },
];

function byTestId(id: string) {
  return document.body.querySelector(
    `[data-testid="${id}"]`,
  ) as HTMLElement | null;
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

function setSelect(id: string, value: string) {
  const el = byTestId(id) as HTMLSelectElement | null;
  if (!el) throw new Error(`missing select ${id}`);
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

async function settle() {
  for (let i = 0; i < 4; i += 1) await nextTick();
}

function mountModal(income: RecurringIncome | null = null) {
  return mount(RecurringIncomeModal, {
    props: { open: true, income, accounts, categories, baseCurrency: 'PEN' },
    attachTo: document.body,
  });
}

describe('RecurringIncomeModal.vue', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
  });

  it('offers only INCOME categories plus the empty Sin categoría option (D7)', async () => {
    mountModal();
    await settle();

    expect(byTestId('recurring-income-category-cat-income')).not.toBeNull();
    expect(byTestId('recurring-income-category-cat-food')).toBeNull();
    expect(byTestId('recurring-income-category-none')?.textContent).toContain(
      'Sin categoría',
    );
  });

  it('creates a fixed recurring income without sending a userId', async () => {
    const wrapper = mountModal();
    await settle();

    setInput('recurring-income-name', 'Sueldo');
    setInput('recurring-income-amount', '1500');
    setSelect('recurring-income-currency', 'PEN');
    setInput('recurring-income-next-due-date', '2026-12-01');
    await settle();
    click(byTestId('recurring-income-submit'));
    await settle();

    expect(wrapper.emitted('create')?.[0]?.[0]).toEqual({
      name: 'Sueldo',
      accountId: 'acc-1',
      categoryId: 'cat-income',
      amount: 1500,
      isEstimated: false,
      currency: 'PEN',
      frequency: 'MONTHLY',
      customIntervalDays: null,
      nextDueDate: '2026-12-01',
    });
    expect(
      Object.keys(wrapper.emitted('create')![0][0] as object),
    ).not.toContain('userId');
    expect(
      Object.keys(wrapper.emitted('create')![0][0] as object),
    ).not.toContain('taxCategory');
  });

  it('marks the amount as estimated and omits the category when Sin categoría is chosen (D2)', async () => {
    const wrapper = mountModal();
    await settle();

    setInput('recurring-income-name', 'Freelance');
    setInput('recurring-income-amount', '400');
    click(byTestId('recurring-income-category-none'));
    click(byTestId('recurring-income-kind-estimated'));
    await settle();
    click(byTestId('recurring-income-submit'));
    await settle();

    expect(wrapper.emitted('create')?.[0]?.[0]).toEqual(
      expect.objectContaining({
        name: 'Freelance',
        isEstimated: true,
        categoryId: null,
      }),
    );
  });

  it('sends the custom interval days only for a CUSTOM frequency', async () => {
    const wrapper = mountModal();
    await settle();

    setInput('recurring-income-name', 'Trabajo puntual');
    setInput('recurring-income-amount', '300');
    setSelect('recurring-income-frequency', 'CUSTOM');
    await settle();
    setInput('recurring-income-custom-days', '45');
    await settle();
    click(byTestId('recurring-income-submit'));
    await settle();

    expect(wrapper.emitted('create')?.[0]?.[0]).toEqual(
      expect.objectContaining({ frequency: 'CUSTOM', customIntervalDays: 45 }),
    );
  });

  it('shows a validation message and does not emit when the amount is not positive', async () => {
    const wrapper = mountModal();
    await settle();

    setInput('recurring-income-name', 'Sueldo');
    setInput('recurring-income-amount', '0');
    await settle();
    click(byTestId('recurring-income-submit'));
    await settle();

    expect(byTestId('recurring-income-errors')?.textContent).toContain(
      'El monto recurrente debe ser mayor a 0',
    );
    expect(wrapper.emitted('create')).toBeUndefined();
  });

  it('prefills the form when editing and emits update with the row id', async () => {
    const existing: RecurringIncome = {
      id: 'ri-1',
      userId: 'u1',
      accountId: 'acc-1',
      categoryId: 'cat-income',
      name: 'Sueldo',
      amount: 1000,
      isEstimated: true,
      currency: 'USD',
      frequency: 'MONTHLY',
      customIntervalDays: null,
      nextDueDate: '2026-12-01',
      isActive: true,
      createdAt: '',
      updatedAt: '',
    };

    const wrapper = mountModal(existing);
    await settle();

    expect((byTestId('recurring-income-name') as HTMLInputElement).value).toBe(
      'Sueldo',
    );
    expect(
      (byTestId('recurring-income-amount') as HTMLInputElement).value,
    ).toBe('1000');

    setInput('recurring-income-amount', '1200');
    await settle();
    click(byTestId('recurring-income-submit'));
    await settle();

    expect(wrapper.emitted('update')?.[0]).toEqual([
      'ri-1',
      {
        name: 'Sueldo',
        accountId: 'acc-1',
        categoryId: 'cat-income',
        amount: 1200,
        isEstimated: true,
        currency: 'USD',
        frequency: 'MONTHLY',
        customIntervalDays: null,
        nextDueDate: '2026-12-01',
      },
    ]);
  });
});
