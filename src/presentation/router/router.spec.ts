import { setActivePinia, createPinia } from 'pinia';

import { createRouter, createWebHistory } from 'vue-router';

import { describe, expect, it, beforeEach } from 'vitest';

import { useAuthStore } from '../store/auth';
import { router as appRouter } from './index';
import LoginView from '../views/LoginView.vue';
import BudgetsView from '../views/BudgetsView.vue';
import AccountsView from '../views/AccountsView.vue';
import DashboardView from '../views/DashboardView.vue';
import CategoriesView from '../views/CategoriesView.vue';
import TransactionsView from '../views/TransactionsView.vue';
import SubscriptionsView from '../views/SubscriptionsView.vue';

function createTestRouter() {
  const routes = [
    { path: '/', redirect: '/dashboard' },
    { path: '/login', name: 'login', component: LoginView },
    { path: '/register', redirect: '/login' },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: DashboardView,
      meta: { requiresAuth: true },
    },
    {
      path: '/cuentas',
      name: 'accounts',
      component: AccountsView,
      meta: { requiresAuth: true },
    },
    {
      path: '/movimientos',
      name: 'transactions',
      component: TransactionsView,
      meta: { requiresAuth: true },
    },
    {
      path: '/presupuestos',
      name: 'budgets',
      component: BudgetsView,
      meta: { requiresAuth: true },
    },
    {
      path: '/metas',
      name: 'goals',
      component: DashboardView,
      meta: { requiresAuth: true },
    },
    {
      path: '/suscripciones',
      name: 'subscriptions',
      component: SubscriptionsView,
      meta: { requiresAuth: true },
    },
    {
      path: '/plantillas',
      name: 'transaction-templates',
      component: DashboardView,
      meta: { requiresAuth: true },
    },
    {
      path: '/impuestos',
      name: 'tax',
      component: DashboardView,
      meta: { requiresAuth: true },
    },
    {
      path: '/categorias',
      name: 'categories',
      component: CategoriesView,
      meta: { requiresAuth: true },
    },
    {
      path: '/reportes',
      name: 'reports',
      component: DashboardView,
      meta: { requiresAuth: true },
    },
    {
      path: '/perfil',
      name: 'profile',
      component: DashboardView,
      meta: { requiresAuth: true },
    },
    {
      path: '/admin/users',
      name: 'admin-users',
      component: DashboardView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/integraciones',
      name: 'integrations',
      component: DashboardView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
  ];

  const r = createRouter({
    history: createWebHistory(),
    routes,
  });

  r.beforeEach(async (to, _from, next) => {
    const authStore = useAuthStore();
    if (authStore.accessToken && !authStore.user) {
      await authStore.fetchMe();
    }
    if (to.meta.requiresAuth && !authStore.isAuthenticated) {
      next('/login');
    } else if (to.meta.requiresAdmin && !authStore.isAdmin) {
      next('/dashboard');
    } else if (
      to.name === 'tax' &&
      (!authStore.user?.taxProfileEnabled ||
        authStore.user?.taxCountry !== 'PE')
    ) {
      next('/dashboard');
    } else if (to.name === 'login' && authStore.isAuthenticated) {
      next('/dashboard');
    } else {
      next();
    }
  });

  return r;
}

describe('Vue Router - Route Protection and Navigation Guards', () => {
  let testRouter: ReturnType<typeof createTestRouter>;

  beforeEach(async () => {
    setActivePinia(createPinia());
    localStorage.clear();
    testRouter = createTestRouter();
  });

  const protectedRoutes = [
    { path: '/dashboard', name: 'dashboard' },
    { path: '/cuentas', name: 'accounts' },
    { path: '/movimientos', name: 'transactions' },
    { path: '/presupuestos', name: 'budgets' },
    { path: '/metas', name: 'goals' },
    { path: '/suscripciones', name: 'subscriptions' },
    { path: '/plantillas', name: 'transaction-templates' },
    { path: '/categorias', name: 'categories' },
    { path: '/reportes', name: 'reports' },
    { path: '/perfil', name: 'profile' },
    { path: '/admin/users', name: 'admin-users' },
    { path: '/integraciones', name: 'integrations' },
  ];

  protectedRoutes.forEach(({ path }) => {
    it(`should block unauthenticated access to ${path} and redirect to /login`, async () => {
      const authStore = useAuthStore();
      await authStore.logout();

      await testRouter.push(path);
      await testRouter.isReady();

      expect(testRouter.currentRoute.value.path).toBe('/login');
    });
  });

  it('should redirect /register to /login', async () => {
    await testRouter.push('/register');
    await testRouter.isReady();
    expect(testRouter.currentRoute.value.path).toBe('/login');
  });

  it('should allow access to protected routes when authenticated', async () => {
    const authStore = useAuthStore();
    authStore.accessToken = 'valid-token';
    authStore.user = {
      id: 'u-1',
      email: 'daniel@lascar.dev',
      name: 'Daniel',
      role: 'USER',
      createdAt: '',
    };

    await testRouter.push('/cuentas');
    await testRouter.isReady();
    expect(testRouter.currentRoute.value.path).toBe('/cuentas');

    await testRouter.push('/dashboard');
    await testRouter.isReady();
    expect(testRouter.currentRoute.value.path).toBe('/dashboard');
  });

  it('should block non-admin user from accessing /admin/users and redirect to /dashboard', async () => {
    const authStore = useAuthStore();
    authStore.accessToken = 'valid-token';
    authStore.user = {
      id: 'u-1',
      email: 'user@lascar.dev',
      name: 'Regular User',
      role: 'USER',
      createdAt: '',
    };

    await testRouter.push('/admin/users');
    await testRouter.isReady();
    expect(testRouter.currentRoute.value.path).toBe('/dashboard');
  });

  it('should allow admin user to access /admin/users', async () => {
    const authStore = useAuthStore();
    authStore.accessToken = 'valid-token';
    authStore.user = {
      id: 'u-1',
      email: 'admin@lascar.dev',
      name: 'Admin User',
      role: 'ADMIN',
      createdAt: '',
    };

    await testRouter.push('/admin/users');
    await testRouter.isReady();
    expect(testRouter.currentRoute.value.path).toBe('/admin/users');
  });

  it('should redirect authenticated user from /login to /dashboard', async () => {
    const authStore = useAuthStore();
    authStore.accessToken = 'valid-token';
    authStore.user = {
      id: 'u-1',
      email: 'daniel@lascar.dev',
      name: 'Daniel',
      role: 'USER',
      createdAt: '',
    };

    await testRouter.push('/login');
    await testRouter.isReady();
    expect(testRouter.currentRoute.value.path).toBe('/dashboard');
  });

  it('should redirect non-PE user from /impuestos to /dashboard', async () => {
    const authStore = useAuthStore();
    authStore.accessToken = 'valid-token';
    authStore.user = {
      id: 'u-venezuela',
      email: 'madre@lascar.dev',
      name: 'Madre',
      role: 'USER',
      taxProfileEnabled: false,
      taxCountry: 'VE',
      createdAt: '',
    };

    await testRouter.push('/impuestos');
    await testRouter.isReady();
    expect(testRouter.currentRoute.value.path).toBe('/dashboard');
  });

  it('should allow PE user with active tax profile to access /impuestos', async () => {
    const authStore = useAuthStore();
    authStore.accessToken = 'valid-token';
    authStore.user = {
      id: 'u-peru',
      email: 'daniel@lascar.dev',
      name: 'Daniel',
      role: 'USER',
      taxProfileEnabled: true,
      taxCountry: 'PE',
      createdAt: '',
    };

    await testRouter.push('/impuestos');
    await testRouter.isReady();
    expect(testRouter.currentRoute.value.path).toBe('/impuestos');
  });

  it('registers the Integraciones view on /integraciones behind the same ADMIN meta as /admin/users (S10)', () => {
    const resolved = appRouter.resolve('/integraciones');

    expect(resolved.name).toBe('integrations');
    expect(resolved.matched[0]?.meta.requiresAuth).toBe(true);
    expect(resolved.matched[0]?.meta.requiresAdmin).toBe(true);
  });

  it('blocks a non-admin user from /integraciones and redirects to /dashboard (S10)', async () => {
    const authStore = useAuthStore();
    authStore.accessToken = 'valid-token';
    authStore.user = {
      id: 'u-1',
      email: 'user@lascar.dev',
      name: 'Regular User',
      role: 'USER',
      createdAt: '',
    };

    await testRouter.push('/integraciones');
    await testRouter.isReady();

    expect(testRouter.currentRoute.value.path).toBe('/dashboard');
  });

  it('allows an admin user to access /integraciones (S10)', async () => {
    const authStore = useAuthStore();
    authStore.accessToken = 'valid-token';
    authStore.user = {
      id: 'u-1',
      email: 'admin@lascar.dev',
      name: 'Admin User',
      role: 'ADMIN',
      createdAt: '',
    };

    await testRouter.push('/integraciones');
    await testRouter.isReady();

    expect(testRouter.currentRoute.value.path).toBe('/integraciones');
  });

  it('registers the Plantillas view on /plantillas behind the auth meta (S6)', () => {
    const resolved = appRouter.resolve('/plantillas');

    expect(resolved.name).toBe('transaction-templates');
    expect(resolved.matched[0]?.meta.requiresAuth).toBe(true);
  });

  it('registers the Perfil view on /perfil behind the auth meta (S3)', () => {
    const resolved = appRouter.resolve('/perfil');

    expect(resolved.name).toBe('profile');
    expect(resolved.matched[0]?.meta.requiresAuth).toBe(true);
  });

  it('registers the Ingresos recurrentes view on /ingresos-recurrentes behind the auth meta (S2)', () => {
    const resolved = appRouter.resolve('/ingresos-recurrentes');

    expect(resolved.name).toBe('recurring-incomes');
    expect(resolved.matched[0]?.meta.requiresAuth).toBe(true);
  });

  it('registers the Gastos compartidos view on /compartidos behind the auth meta (S4)', () => {
    const resolved = appRouter.resolve('/compartidos');

    expect(resolved.name).toBe('shared-expenses');
    expect(resolved.matched[0]?.meta.requiresAuth).toBe(true);
  });
});
