import { createPinia, setActivePinia } from 'pinia';

import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TaxView from './TaxView.vue';
import { useAuthStore } from '../store/auth';
import type { Category } from '../../core/entities/Category';
import type { TaxHistoryResult } from '../../core/entities/Tax';
import { ApiClient } from '../../infrastructure/api/api-client';
import { TaxApiClient } from '../../infrastructure/api/TaxApiClient';

vi.mock('../../infrastructure/api/TaxApiClient', () => ({
  TaxApiClient: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    getProjection: vi.fn(),
    getDeductibles: vi.fn(),
    getHistory: vi.fn(),
  },
}));

vi.mock('../../infrastructure/api/api-client', () => ({
  ApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const layoutStub = {
  template: '<div><slot /></div>',
};

const categories: Category[] = [
  {
    id: 'cat-sunat',
    userId: 'user-1',
    name: 'Pagos SUNAT',
    type: 'EXPENSE',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-sunat-child',
    userId: 'user-1',
    name: 'Pago a cuenta',
    type: 'EXPENSE',
    parentId: 'cat-sunat',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-income',
    userId: 'user-1',
    name: 'Honorarios',
    type: 'INCOME',
    createdAt: '',
    updatedAt: '',
  },
];

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

function makeHistory(
  overrides: Partial<TaxHistoryResult> = {},
): TaxHistoryResult {
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const period = `2026-${pad(month)}`;
    const hasPayments = month === 11;
    return {
      period,
      fourthCategoryIncome: month === 1 ? 5000 : 0,
      rheCount: month === 1 ? 1 : 0,
      withholdings: month === 1 ? 400 : 0,
      status:
        month === 1
          ? ('DECLARED' as const)
          : month === 12
            ? ('PENDING' as const)
            : ('NOT_REQUIRED' as const),
      statusBasis:
        month === 1
          ? ('RHE_RECORDED' as const)
          : month === 12
            ? null
            : ('INCOME_BELOW_THRESHOLD' as const),
      dueDate: `${period}-15`,
      dueDateSource: 'SUNAT_TABLE' as const,
      dueDatePassed: false,
      advanceTax: 0,
      cashPaymentDue: 0,
      payments: hasPayments
        ? [
            {
              id: 'p-period',
              date: '2026-11-20T15:00:00.000Z',
              amountPen: 120,
              note: null,
              concept: 'FOURTH_CATEGORY_ADVANCE' as const,
              period: '2026-11',
              assignedBy: 'PERIOD' as const,
            },
            {
              id: 'p-date',
              date: '2026-11-21T15:00:00.000Z',
              amountPen: 50,
              note: null,
              concept: null,
              period: null,
              assignedBy: 'DATE' as const,
            },
          ]
        : [],
      paymentsTotal: hasPayments ? 170 : 0,
    };
  });

  return {
    fiscalYear: 2026,
    rucLastDigit: 4,
    dueDateSource: 'SUNAT_TABLE',
    paymentCategoryId: 'cat-sunat',
    months,
    annualPayments: [
      {
        id: 'p-annual',
        date: '2026-04-10T15:00:00.000Z',
        amountPen: 300,
        note: 'Regularización',
        concept: 'ANNUAL_REGULARIZATION',
        period: '2026',
        assignedBy: 'PERIOD',
      },
    ],
    upcomingDueDates: [
      {
        period: '2026-12',
        dueDate: '2026-12-15',
        dueDateSource: 'SUNAT_TABLE',
        status: 'PENDING',
        statusBasis: null,
        daysUntil: 3,
      },
    ],
    ...overrides,
  };
}

function makeProjection(yearEndForecast: unknown = null) {
  return {
    year: 2026,
    uitValue: 5350,
    currency: 'PEN',
    grossFourthCategory: 60000,
    fourthCategoryDeduction20: 12000,
    netFourthCategory: 48000,
    grossFifthCategory: 0,
    netFifthCategory: 0,
    totalGrossIncome: 60000,
    totalNetWorkIncome: 48000,
    fixedDeduction7Uit: 37450,
    deductible3UitLimit: 16050,
    appliedDeductible3Uit: 0,
    totalDeductions: 37450,
    netTaxableIncome: 10550,
    brackets: [
      {
        bracketNumber: 1,
        description: 'Hasta 5 UIT',
        rate: 0.08,
        uitRange: '0 - 5 UIT',
        taxableAmount: 10550,
        taxAmount: 844,
      },
    ],
    totalCalculatedTax: 844,
    fourthCategoryWithholdings: 0,
    fifthCategoryWithholdings: 0,
    totalWithholdings: 0,
    estimatedTaxDue: 844,
    status: 'PAYMENT_DUE' as const,
    yearEndForecast,
  };
}

const forecast = {
  asOf: '2026-12-22',
  fromDate: '2026-12-23',
  toDate: '2026-12-31',
  expectedFourthCategory: 2000,
  expectedFifthCategory: 0,
  expectedFourthCategoryWithholdings: 160,
  projected: {
    grossFourthCategory: 62000,
    grossFifthCategory: 0,
    fourthCategoryWithholdings: 160,
    fifthCategoryWithholdings: 0,
    totalWithholdings: 160,
    netTaxableIncome: 10550,
    totalCalculatedTax: 844,
    estimatedTaxDue: 684,
    status: 'PAYMENT_DUE' as const,
  },
};

function setupAuth() {
  const auth = useAuthStore();
  auth.accessToken = 'token-1';
  auth.user = {
    id: 'user-1',
    email: 'd@l.local',
    name: 'Daniel',
    role: 'USER',
    timezone: 'UTC',
    createdAt: '',
  };
}

function setupDefaultMocks(
  options: {
    enabled?: boolean;
    taxCountry?: string;
    paymentCategoryId?: string | null;
    forecast?: unknown;
    history?: TaxHistoryResult;
  } = {},
) {
  const {
    enabled = true,
    taxCountry = 'PE',
    paymentCategoryId = 'cat-sunat',
    forecast: yearEndForecast = forecast,
    history = makeHistory(),
  } = options;

  vi.mocked(TaxApiClient.getProfile).mockResolvedValue({
    taxProfileEnabled: enabled,
    taxCountry,
    taxRuc: '15548932014',
    taxPaymentCategoryId: paymentCategoryId,
  });
  vi.mocked(TaxApiClient.getProjection).mockResolvedValue(
    makeProjection(yearEndForecast) as never,
  );
  vi.mocked(TaxApiClient.getDeductibles).mockResolvedValue([]);
  vi.mocked(TaxApiClient.getHistory).mockResolvedValue(history);
  vi.mocked(ApiClient.get).mockImplementation(async (endpoint: string) => {
    if (endpoint.startsWith('/categories')) return categories as never;
    return [] as never;
  });
}

async function mountView() {
  const wrapper = mount(TaxView, {
    global: { stubs: { AppLayout: layoutStub } },
    attachTo: document.body,
  });
  await flushPromises();
  await wrapper.vm.$nextTick();
  return wrapper;
}

describe('TaxView.vue — profile, forecast, history and due dates (criteria 45, 47)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.clearAllMocks();
    setupAuth();
  });

  it('shows the SUNAT payment category picker with only EXPENSE categories and persists it', async () => {
    setupDefaultMocks();
    vi.mocked(TaxApiClient.updateProfile).mockResolvedValueOnce({
      taxProfileEnabled: true,
      taxCountry: 'PE',
      taxRuc: '15548932014',
      taxPaymentCategoryId: 'cat-sunat',
    });
    await mountView();

    expect(document.body.textContent).toContain('Categoría de pagos a SUNAT');
    expect(document.body.textContent).toContain(
      'Los gastos de esta categoría y sus subcategorías entran al historial de pagos a SUNAT.',
    );

    const select = document.body.querySelector(
      '[data-testid="tax-payment-category"]',
    ) as HTMLSelectElement | null;
    expect(select).not.toBeNull();
    const labels = Array.from(select!.options).map((o) =>
      o.textContent?.trim(),
    );
    expect(labels).toContain('Sin categoría de pagos SUNAT');
    expect(labels).toContain('Pagos SUNAT');
    expect(labels).toContain('Pago a cuenta');
    expect(labels).not.toContain('Honorarios');

    select!.value = 'cat-sunat';
    select!.dispatchEvent(new Event('change', { bubbles: true }));
    await flushPromises();

    expect(TaxApiClient.updateProfile).toHaveBeenCalledWith(
      'user-1',
      {
        taxProfileEnabled: true,
        taxCountry: 'PE',
        taxRuc: '15548932014',
        taxPaymentCategoryId: 'cat-sunat',
      },
      'token-1',
    );
  });

  it('renders the year-end forecast with the exact copy when yearEndForecast is non-null', async () => {
    setupDefaultMocks();
    await mountView();

    expect(document.body.textContent).toContain('Estimación al cierre del año');
    expect(document.body.textContent).toContain(
      'Incluye cobros recurrentes pendientes hasta el 31/12. Los pagos realizados no modifican esta estimación.',
    );
    for (const label of [
      'Ingresos 4ta proyectados',
      'Retenciones 4ta estimadas',
      'Ingresos 5ta proyectados',
      'Impuesto calculado',
      'Saldo estimado',
    ]) {
      expect(document.body.textContent).toContain(label);
    }
  });

  it('renders the SUNAT history table, annual payments and upcoming due dates', async () => {
    setupDefaultMocks();
    await mountView();

    expect(document.body.textContent).toContain('Historial SUNAT');
    for (const header of [
      'Período',
      'Ingresos 4ta',
      'RHE emitidos',
      'Retenciones',
      'Estado',
      'Vencimiento',
      'Pagos',
    ]) {
      expect(document.body.textContent).toContain(header);
    }

    expect(
      document.body.querySelectorAll('[data-testid="tax-history-month"]')
        .length,
    ).toBe(12);
    expect(document.body.textContent).toContain('Declarado');
    expect(document.body.textContent).toContain('Pendiente');
    expect(document.body.textContent).toContain('No requerido');
    expect(document.body.textContent).toContain('Sin pagos');
    expect(document.body.textContent).toContain('Pago a cuenta 4ta');
    expect(document.body.textContent).toContain('Asignado por fecha');
    expect(document.body.textContent).toContain('Sin clasificar');

    expect(document.body.textContent).toContain(
      'Regularización anual y otros pagos',
    );
    for (const header of ['Fecha', 'Concepto', 'Período', 'Monto', 'Nota']) {
      expect(document.body.textContent).toContain(header);
    }
    expect(document.body.textContent).toContain('Regularización anual 709');

    expect(document.body.textContent).toContain('Próximos vencimientos');
    expect(document.body.textContent).toContain('Días restantes');
    expect(
      document.body.querySelectorAll('[data-testid="tax-upcoming-due-date"]')
        .length,
    ).toBe(1);
  });

  it('hides the forecast when yearEndForecast is null and keeps the existing cards and empty annual section', async () => {
    setupDefaultMocks({
      paymentCategoryId: null,
      forecast: null,
      history: makeHistory({
        paymentCategoryId: null,
        annualPayments: [],
        upcomingDueDates: [],
      }),
    });
    await mountView();

    expect(document.body.textContent).not.toContain(
      'Estimación al cierre del año',
    );
    expect(document.body.textContent).not.toContain(
      'Regularización anual y otros pagos',
    );

    // Existing tax cards keep working unchanged.
    expect(document.body.textContent).toContain('Ingresos Totales (Bruto)');
    expect(document.body.textContent).toContain(
      'Deducción Adicional de hasta 3 UIT',
    );
    expect(document.body.textContent).toContain(
      'Escala Progresiva Acumulativa (Cálculo por Tramos)',
    );
    expect(document.body.textContent).toContain('2026');

    // History is still rendered with its 12 months.
    expect(
      document.body.querySelectorAll('[data-testid="tax-history-month"]')
        .length,
    ).toBe(12);

    const select = document.body.querySelector(
      '[data-testid="tax-payment-category"]',
    ) as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(document.body.textContent).toContain('Sin vencimientos próximos');
  });

  it('shows the SUNAT history error copy when the history request fails', async () => {
    setupDefaultMocks();
    vi.mocked(TaxApiClient.getHistory).mockRejectedValueOnce(
      new Error('Año inválido "1999": usa un número entero entre 2000 y 2100.'),
    );
    await mountView();

    expect(document.body.textContent).toContain(
      'Error al cargar el historial SUNAT',
    );
  });

  it('keeps the activation flow working when the profile is disabled', async () => {
    setupDefaultMocks({ enabled: false });
    vi.mocked(TaxApiClient.updateProfile).mockResolvedValueOnce({
      taxProfileEnabled: true,
      taxCountry: 'PE',
      taxRuc: '15548932014',
      taxPaymentCategoryId: null,
    });
    vi.mocked(TaxApiClient.getProjection).mockResolvedValue(
      makeProjection(null) as never,
    );
    await mountView();

    expect(document.body.textContent).toContain('Activar Módulo Tributario');
    const button = Array.from(document.body.querySelectorAll('button')).find(
      (el) => el.textContent?.includes('Activar Módulo Tributario'),
    );
    expect(button).toBeTruthy();
    button!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();

    expect(TaxApiClient.updateProfile).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ taxProfileEnabled: true }),
      'token-1',
    );
  });

  it('does not fetch history or show additions when the profile is disabled', async () => {
    setupDefaultMocks({ enabled: false });
    await mountView();

    expect(TaxApiClient.getHistory).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Activar Módulo Tributario');
    expect(document.body.textContent).not.toContain(
      'Categoría de pagos a SUNAT',
    );
    expect(document.body.textContent).not.toContain('Historial SUNAT');
    expect(document.body.textContent).not.toContain(
      'Estimación al cierre del año',
    );
    expect(document.body.textContent).not.toContain('Próximos vencimientos');
  });

  it('hides every addition and skips history for an enabled profile outside Peru', async () => {
    setupDefaultMocks({ taxCountry: 'VE' });
    await mountView();

    expect(TaxApiClient.getHistory).not.toHaveBeenCalled();
    expect(
      vi
        .mocked(ApiClient.get)
        .mock.calls.filter((call) => String(call[0]).startsWith('/categories'))
        .length,
    ).toBe(0);

    // Pre-existing active dashboard still renders.
    expect(document.body.textContent).toContain('Ingresos Totales (Bruto)');
    expect(document.body.textContent).toContain(
      'Escala Progresiva Acumulativa (Cálculo por Tramos)',
    );

    expect(document.body.textContent).not.toContain(
      'Categoría de pagos a SUNAT',
    );
    expect(document.body.textContent).not.toContain(
      'Estimación al cierre del año',
    );
    expect(document.body.textContent).not.toContain('Historial SUNAT');
    expect(document.body.textContent).not.toContain(
      'Regularización anual y otros pagos',
    );
    expect(document.body.textContent).not.toContain('Próximos vencimientos');
  });
});
