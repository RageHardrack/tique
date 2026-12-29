import { createPinia, setActivePinia } from 'pinia';

import { RouterLinkStub, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import SidebarNav from './SidebarNav.vue';
import { useAuthStore } from '../../store/auth';

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useRoute: () => ({ path: '/dashboard' }),
    useRouter: () => ({ push: vi.fn() }),
  };
});

function mountSidebar(role: 'ADMIN' | 'USER') {
  const pinia = createPinia();
  setActivePinia(pinia);

  const auth = useAuthStore();
  auth.user = {
    id: 'u-1',
    email: `${role.toLowerCase()}@lascar.dev`,
    name: role,
    role,
    createdAt: '',
  };

  return mount(SidebarNav, {
    global: {
      plugins: [pinia],
      stubs: {
        RouterLink: RouterLinkStub,
        Icon: {
          name: 'Icon',
          props: ['name'],
          template: '<i data-testid="icon" :name="name" />',
        },
        UButton: true,
      },
    },
  });
}

function navPaths(wrapper: ReturnType<typeof mountSidebar>): string[] {
  return wrapper
    .findAllComponents(RouterLinkStub)
    .map((link) => String((link.props('to') as string) ?? ''));
}

describe('SidebarNav.vue - Integraciones entry (S10)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows Integraciones next to Usuarios for an ADMIN', () => {
    const wrapper = mountSidebar('ADMIN');
    const paths = navPaths(wrapper);

    expect(paths).toContain('/integraciones');
    expect(paths.indexOf('/integraciones')).toBe(
      paths.indexOf('/admin/users') + 1,
    );
    expect(
      wrapper
        .findAllComponents(RouterLinkStub)
        .find((link) => link.props('to') === '/integraciones')
        ?.text(),
    ).toContain('Integraciones');
  });

  it('uses an existing Heroicons icon for Integraciones (S8)', () => {
    const wrapper = mountSidebar('ADMIN');
    const link = wrapper
      .findAllComponents(RouterLinkStub)
      .find((l) => l.props('to') === '/integraciones');

    const icon = link?.find('[data-testid="icon"]');
    expect(icon?.attributes('name')).toBe('i-heroicons-puzzle-piece');
  });

  it('does not show Integraciones for a regular USER', () => {
    const wrapper = mountSidebar('USER');

    expect(navPaths(wrapper)).not.toContain('/integraciones');
    expect(navPaths(wrapper)).not.toContain('/admin/users');
  });

  it('shows Perfil to every user, ADMIN or not (S3)', () => {
    for (const role of ['ADMIN', 'USER'] as const) {
      const wrapper = mountSidebar(role);

      expect(navPaths(wrapper)).toContain('/perfil');
      expect(
        wrapper
          .findAllComponents(RouterLinkStub)
          .find((link) => link.props('to') === '/perfil')
          ?.text(),
      ).toContain('Perfil');
    }
  });

  it('shows Ingresos recurrentes next to Suscripciones for every user (S2)', () => {
    const wrapper = mountSidebar('USER');
    const paths = navPaths(wrapper);

    expect(paths).toContain('/ingresos-recurrentes');
    expect(paths.indexOf('/ingresos-recurrentes')).toBe(
      paths.indexOf('/suscripciones') + 1,
    );
    expect(
      wrapper
        .findAllComponents(RouterLinkStub)
        .find((link) => link.props('to') === '/ingresos-recurrentes')
        ?.text(),
    ).toContain('Ingresos recurrentes');
  });

  it('shows Gastos compartidos for every authenticated user with the users icon (S4)', () => {
    for (const role of ['ADMIN', 'USER'] as const) {
      const wrapper = mountSidebar(role);
      const paths = navPaths(wrapper);
      const link = wrapper
        .findAllComponents(RouterLinkStub)
        .find((item) => item.props('to') === '/compartidos');

      expect(paths).toContain('/compartidos');
      expect(link?.text()).toContain('Gastos compartidos');
      expect(link?.find('[data-testid="icon"]').attributes('name')).toBe(
        'i-heroicons-users',
      );
    }
  });
});
