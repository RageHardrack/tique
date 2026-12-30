import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import SplitEditor from './SplitEditor.vue';
import type {
  HouseholdMember,
  SplitFormState,
} from '../../../core/entities/SharedExpense';

const members: HouseholdMember[] = [
  { id: 'u1', name: 'Daniel', email: 'daniel@example.com', role: 'OWNER' },
  { id: 'u2', name: 'Mamá', email: 'mama@example.com', role: 'MEMBER' },
  { id: 'u3', name: 'Ana', email: 'ana@example.com', role: 'MEMBER' },
  {
    id: 'u4',
    name: 'Ex miembro',
    email: 'ex@example.com',
    role: 'MEMBER',
    status: 'REMOVED',
  },
];

function makeState(overrides: Partial<SplitFormState> = {}): SplitFormState {
  return {
    method: 'EQUAL',
    payerUserId: 'u1',
    participants: [
      { userId: 'u1', selected: true, splitValue: null },
      { userId: 'u2', selected: true, splitValue: null },
      { userId: 'u3', selected: true, splitValue: null },
    ],
    ...overrides,
  };
}

function mountEditor(state: SplitFormState, total = 100, currentUserId = 'u1') {
  return mount(SplitEditor, {
    props: {
      modelValue: state,
      members,
      total,
      currency: 'USD',
      currentUserId,
    },
  });
}

describe('SplitEditor.vue', () => {
  it('renders the Spanish split labels and only offers ACTIVE member checkboxes', () => {
    const wrapper = mountEditor(makeState());

    const text = wrapper.text();
    expect(text).toContain('¿Quién pagó?');
    expect(text).toContain('Participantes');
    expect(text).toContain('Tu parte');
    expect(text).toContain('Vista previa');
    expect(text).toContain('Partes iguales');
    expect(text).toContain('Porcentaje');
    expect(text).toContain('Monto fijo');
    expect(text).toContain('Partes');

    expect(wrapper.find('[data-testid="participant-u1"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="participant-u2"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="participant-u3"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="participant-u4"]').exists()).toBe(false);
  });

  it('previews 100 EQUAL among 3 with 33.34 on the payer and 33.33 for the rest', () => {
    const wrapper = mountEditor(makeState({ payerUserId: 'u2' }));

    expect(wrapper.find('[data-testid="preview-u2"]').text()).toContain(
      '33.34',
    );
    expect(wrapper.find('[data-testid="preview-u1"]').text()).toContain(
      '33.33',
    );
    expect(wrapper.find('[data-testid="preview-u3"]').text()).toContain(
      '33.33',
    );
    expect(wrapper.find('[data-testid="tu-parte"]').text()).toContain('33.33');
  });

  it('shows the local Spanish guard when PERCENT does not sum 100', () => {
    const wrapper = mountEditor(
      makeState({
        method: 'PERCENT',
        participants: [
          { userId: 'u1', selected: true, splitValue: 60 },
          { userId: 'u2', selected: true, splitValue: 30 },
        ],
      }),
    );

    expect(wrapper.find('[data-testid="split-validation"]').text()).toBe(
      'La suma de porcentajes debe ser 100',
    );
  });

  it('shows the local Spanish guard when FIXED does not sum the bill total', () => {
    const wrapper = mountEditor(
      makeState({
        method: 'FIXED',
        participants: [
          { userId: 'u1', selected: true, splitValue: 60 },
          { userId: 'u2', selected: true, splitValue: 30 },
        ],
      }),
    );

    expect(wrapper.find('[data-testid="split-validation"]').text()).toBe(
      'La suma de montos debe ser igual al total',
    );
  });

  it('renders a per-participant input according to the selected method', () => {
    const wrapper = mountEditor(
      makeState({
        method: 'SHARES',
        participants: [
          { userId: 'u1', selected: true, splitValue: 1 },
          { userId: 'u2', selected: true, splitValue: 3 },
          { userId: 'u3', selected: false, splitValue: null },
        ],
      }),
    );

    expect(wrapper.find('[data-testid="split-value-u1"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="split-value-u2"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="split-value-u3"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="preview-u1"]').text()).toContain(
      '25.00',
    );
    expect(wrapper.find('[data-testid="preview-u2"]').text()).toContain(
      '75.00',
    );
  });
});
