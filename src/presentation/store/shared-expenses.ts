import { computed, ref } from 'vue';

import { defineStore } from 'pinia';

import { useAuthStore } from './auth';
import { useExchangeRateStore } from './exchange-rates';
import { SharedExpenseService } from '../../core/services/SharedExpenseService';
import {
  SharedReminderService,
  type SharedReminder,
} from '../../core/services/SharedReminderService';
import {
  SharedBalanceService,
  type CounterpartyBalance,
} from '../../core/services/SharedBalanceService';
import type {
  ConfirmSettlementInput,
  ConfirmSharedBillPeriodInput,
  CreateSettlementInput,
  CreateSharedBillInput,
  Household,
  HouseholdBalance,
  HouseholdInvitation,
  HouseholdMember,
  RejectSettlementInput,
  SharedBill,
  SharedBillShare,
  SharedBillTemplate,
  SharedBillTemplateInput,
  Settlement,
  UpdateSharedBillInput,
  UpdateSharedBillTemplateInput,
} from '../../core/entities/SharedExpense';

export const useSharedExpensesStore = defineStore('shared-expenses', () => {
  const households = ref<Household[]>([]);
  const activeHouseholdId = ref<string | null>(null);
  const members = ref<HouseholdMember[]>([]);
  const receivedInvitations = ref<HouseholdInvitation[]>([]);
  const sentInvitations = ref<HouseholdInvitation[]>([]);
  const templates = ref<SharedBillTemplate[]>([]);
  const bills = ref<SharedBill[]>([]);
  const balances = ref<HouseholdBalance[]>([]);
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  const activeHousehold = computed(
    () =>
      households.value.find(
        (household) => household.id === activeHouseholdId.value,
      ) ?? null,
  );

  const shares = computed<SharedBillShare[]>(() =>
    bills.value.flatMap((bill) => bill.shares ?? []),
  );

  const settlements = computed<Settlement[]>(() =>
    bills.value.flatMap((bill) => bill.settlements ?? []),
  );

  const pendingInvitationCount = computed(
    () => receivedInvitations.value.length,
  );

  function round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  const computedBalances = computed<CounterpartyBalance[]>(() => {
    const auth = useAuthStore();
    const rates = useExchangeRateStore();
    const userId = auth.user?.id ?? '';
    if (!userId) return [];
    const convert = (
      amount: number,
      from: string,
      to: typeof rates.baseCurrency,
    ): number => rates.convert(amount, from, to);

    const serverRows: CounterpartyBalance[] = balances.value.map((row) => ({
      householdId: row.householdId,
      counterpartyUserId: row.counterpartyUserId,
      counterpartyName: row.counterpartyName,
      currency: row.currency,
      theyOweYou: row.theyOwe,
      youOweThem: row.youOwe,
      theyOweYouBase: round2(
        convert(row.theyOwe, row.currency, rates.baseCurrency),
      ),
      youOweThemBase: round2(
        convert(row.youOwe, row.currency, rates.baseCurrency),
      ),
    }));

    if (bills.value.length === 0) {
      return serverRows;
    }

    const rows = SharedBalanceService.compute({
      userId,
      baseCurrency: rates.baseCurrency,
      convertFn: convert,
      households: households.value,
      bills: bills.value,
      shares: shares.value,
      settlements: settlements.value,
      members: members.value,
    });
    const memberIds = new Set(members.value.map((member) => member.id));
    if (
      rows.some((row) => !memberIds.has(row.counterpartyUserId)) ||
      (rows.length === 0 && serverRows.length > 0)
    ) {
      return serverRows;
    }
    return rows;
  });

  const sharedReminders = computed<SharedReminder[]>(() => {
    const auth = useAuthStore();
    const userId = auth.user?.id ?? '';
    if (!userId) return [];
    return SharedReminderService.build({
      receivedInvitations: receivedInvitations.value,
      bills: bills.value,
      shares: shares.value,
      settlements: settlements.value,
      templates: templates.value,
      userId,
      timezone: auth.user?.timezone ?? null,
    });
  });

  function token(): string | null {
    return useAuthStore().accessToken;
  }

  function recordError(err: unknown, fallback: string): void {
    error.value = (err as Error).message || fallback;
  }

  function clearHouseholdData(): void {
    members.value = [];
    sentInvitations.value = [];
    templates.value = [];
    bills.value = [];
    balances.value = [];
  }

  async function loadHouseholdData(): Promise<void> {
    const householdId = activeHouseholdId.value;
    if (!householdId) {
      clearHouseholdData();
      return;
    }
    try {
      const authToken = token();
      const [memberRows, sentRows, templateRows, billRows, balanceRows] =
        await Promise.all([
          SharedExpenseService.listMembers(householdId, authToken),
          SharedExpenseService.listSentInvitations(householdId, authToken),
          SharedExpenseService.listTemplates(householdId, authToken),
          SharedExpenseService.listBills(householdId, {}, authToken),
          SharedExpenseService.listBalances(householdId, authToken),
        ]);
      members.value = memberRows ?? [];
      sentInvitations.value = sentRows ?? [];
      templates.value = templateRows ?? [];
      bills.value = billRows ?? [];
      balances.value = balanceRows ?? [];
    } catch (err: unknown) {
      recordError(err, 'Error al cargar el hogar');
    }
  }

  async function refreshHousehold(): Promise<void> {
    await loadHouseholdData();
  }

  async function fetchHouseholds(): Promise<void> {
    try {
      const rows = (await SharedExpenseService.listHouseholds(token())) ?? [];
      households.value = rows;
      if (
        activeHouseholdId.value &&
        !rows.some((household) => household.id === activeHouseholdId.value)
      ) {
        activeHouseholdId.value = null;
        clearHouseholdData();
      }
    } catch (err: unknown) {
      recordError(err, 'Error al cargar hogares');
    }
  }

  async function fetchReceivedInvitations(): Promise<void> {
    try {
      receivedInvitations.value =
        (await SharedExpenseService.listMyInvitations(token())) ?? [];
    } catch (err: unknown) {
      recordError(err, 'Error al cargar invitaciones');
    }
  }

  async function initialize(): Promise<void> {
    isLoading.value = true;
    error.value = null;
    try {
      const authToken = token();
      const [householdRows, invitationRows] = await Promise.all([
        SharedExpenseService.listHouseholds(authToken),
        SharedExpenseService.listMyInvitations(authToken),
      ]);
      households.value = householdRows ?? [];
      receivedInvitations.value = invitationRows ?? [];
      if (households.value.length > 0) {
        const stillExists = households.value.some(
          (household) => household.id === activeHouseholdId.value,
        );
        activeHouseholdId.value = stillExists
          ? activeHouseholdId.value
          : households.value[0].id;
        await loadHouseholdData();
      } else {
        activeHouseholdId.value = null;
        clearHouseholdData();
      }
    } catch (err: unknown) {
      recordError(err, 'Error al cargar gastos compartidos');
    } finally {
      isLoading.value = false;
    }
  }

  async function selectHousehold(householdId: string): Promise<void> {
    activeHouseholdId.value = householdId;
    clearHouseholdData();
    isLoading.value = true;
    error.value = null;
    try {
      await loadHouseholdData();
    } finally {
      isLoading.value = false;
    }
  }

  async function createHousehold(name: string): Promise<Household | null> {
    isLoading.value = true;
    error.value = null;
    try {
      const created = await SharedExpenseService.createHousehold(name, token());
      await fetchHouseholds();
      if (created?.id) {
        await selectHousehold(created.id);
      }
      return created;
    } catch (err: unknown) {
      recordError(err, 'Error al crear el hogar');
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function inviteByEmail(
    email: string,
  ): Promise<{ id: string; status: 'PENDING' }> {
    const householdId = activeHouseholdId.value;
    if (!householdId) {
      throw new Error('Selecciona un hogar primero');
    }
    isLoading.value = true;
    error.value = null;
    try {
      const result = await SharedExpenseService.invite(
        householdId,
        email,
        token(),
      );
      sentInvitations.value =
        (await SharedExpenseService.listSentInvitations(
          householdId,
          token(),
        )) ?? [];
      return result;
    } catch (err: unknown) {
      recordError(err, 'Error al enviar la invitación');
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function cancelInvitation(invitationId: string): Promise<void> {
    const householdId = activeHouseholdId.value;
    if (!householdId) return;
    error.value = null;
    try {
      await SharedExpenseService.cancelInvitation(
        householdId,
        invitationId,
        token(),
      );
      sentInvitations.value =
        (await SharedExpenseService.listSentInvitations(
          householdId,
          token(),
        )) ?? [];
    } catch (err: unknown) {
      recordError(err, 'Error al cancelar la invitación');
      throw err;
    }
  }

  async function acceptInvitation(invitationId: string): Promise<void> {
    isLoading.value = true;
    error.value = null;
    try {
      await SharedExpenseService.acceptInvitation(invitationId, token());
      const authToken = token();
      const [invitationRows, householdRows] = await Promise.all([
        SharedExpenseService.listMyInvitations(authToken),
        SharedExpenseService.listHouseholds(authToken),
      ]);
      receivedInvitations.value = invitationRows ?? [];
      households.value = householdRows ?? [];
    } catch (err: unknown) {
      recordError(err, 'Error al aceptar la invitación');
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function declineInvitation(invitationId: string): Promise<void> {
    isLoading.value = true;
    error.value = null;
    try {
      await SharedExpenseService.declineInvitation(invitationId, token());
      receivedInvitations.value =
        (await SharedExpenseService.listMyInvitations(token())) ?? [];
    } catch (err: unknown) {
      recordError(err, 'Error al rechazar la invitación');
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function removeMember(userId: string): Promise<void> {
    const householdId = activeHouseholdId.value;
    if (!householdId) return;
    error.value = null;
    try {
      await SharedExpenseService.removeMember(householdId, userId, token());
      await refreshHousehold();
    } catch (err: unknown) {
      recordError(err, 'Error al quitar al miembro');
      throw err;
    }
  }

  async function createTemplate(
    payload: SharedBillTemplateInput,
  ): Promise<SharedBillTemplate> {
    const householdId = activeHouseholdId.value;
    if (!householdId) {
      throw new Error('Selecciona un hogar primero');
    }
    error.value = null;
    try {
      const created = await SharedExpenseService.createTemplate(
        householdId,
        payload,
        token(),
      );
      templates.value = [...templates.value, created];
      return created;
    } catch (err: unknown) {
      recordError(err, 'Error al crear la plantilla');
      throw err;
    }
  }

  async function updateTemplate(
    templateId: string,
    payload: UpdateSharedBillTemplateInput,
  ): Promise<SharedBillTemplate> {
    const householdId = activeHouseholdId.value;
    if (!householdId) {
      throw new Error('Selecciona un hogar primero');
    }
    error.value = null;
    try {
      const updated = await SharedExpenseService.updateTemplate(
        householdId,
        templateId,
        payload,
        token(),
      );
      templates.value = templates.value.map((template) =>
        template.id === templateId ? updated : template,
      );
      return updated;
    } catch (err: unknown) {
      recordError(err, 'Error al actualizar la plantilla');
      throw err;
    }
  }

  async function deleteTemplate(templateId: string): Promise<void> {
    const householdId = activeHouseholdId.value;
    if (!householdId) return;
    error.value = null;
    try {
      await SharedExpenseService.deleteTemplate(
        householdId,
        templateId,
        token(),
      );
      templates.value = templates.value.filter(
        (template) => template.id !== templateId,
      );
    } catch (err: unknown) {
      recordError(err, 'Error al eliminar la plantilla');
      throw err;
    }
  }

  async function createBill(
    payload: CreateSharedBillInput,
  ): Promise<SharedBill> {
    const householdId = activeHouseholdId.value;
    if (!householdId) {
      throw new Error('Selecciona un hogar primero');
    }
    error.value = null;
    try {
      const created = await SharedExpenseService.createBill(
        householdId,
        payload,
        token(),
      );
      await refreshHousehold();
      return created;
    } catch (err: unknown) {
      recordError(err, 'Error al registrar el gasto');
      throw err;
    }
  }

  async function confirmPeriod(
    templateId: string,
    payload: ConfirmSharedBillPeriodInput,
  ): Promise<SharedBill> {
    const householdId = activeHouseholdId.value;
    if (!householdId) {
      throw new Error('Selecciona un hogar primero');
    }
    error.value = null;
    try {
      const created = await SharedExpenseService.confirmPeriod(
        householdId,
        templateId,
        payload,
        token(),
      );
      await refreshHousehold();
      return created;
    } catch (err: unknown) {
      recordError(err, 'Error al confirmar el gasto del período');
      throw err;
    }
  }

  async function updateBill(
    billId: string,
    payload: UpdateSharedBillInput,
  ): Promise<SharedBill> {
    const householdId = activeHouseholdId.value;
    if (!householdId) {
      throw new Error('Selecciona un hogar primero');
    }
    error.value = null;
    try {
      const updated = await SharedExpenseService.updateBill(
        householdId,
        billId,
        payload,
        token(),
      );
      await refreshHousehold();
      return updated;
    } catch (err: unknown) {
      recordError(err, 'Error al editar el monto');
      throw err;
    }
  }

  async function updateBillPayerCategory(
    billId: string,
    payerCategoryId: string,
  ): Promise<SharedBill> {
    const householdId = activeHouseholdId.value;
    if (!householdId) {
      throw new Error('Selecciona un hogar primero');
    }
    error.value = null;
    try {
      const updated = await SharedExpenseService.updateBillPayerCategory(
        householdId,
        billId,
        payerCategoryId,
        token(),
      );
      if (updated) {
        bills.value = bills.value.map((bill) =>
          bill.id === billId ? updated : bill,
        );
      }
      return updated;
    } catch (err: unknown) {
      recordError(err, 'Error al guardar la categoría del gasto');
      throw err;
    }
  }

  async function voidBill(billId: string): Promise<void> {
    const householdId = activeHouseholdId.value;
    if (!householdId) return;
    error.value = null;
    try {
      await SharedExpenseService.voidBill(householdId, billId, token());
      await refreshHousehold();
    } catch (err: unknown) {
      recordError(err, 'Error al anular el gasto');
      throw err;
    }
  }

  async function markPaid(
    billId: string,
    shareId: string,
    payload: CreateSettlementInput,
  ): Promise<void> {
    const householdId = activeHouseholdId.value;
    if (!householdId) return;
    error.value = null;
    try {
      await SharedExpenseService.markPaid(
        householdId,
        billId,
        shareId,
        payload,
        token(),
      );
      await refreshHousehold();
    } catch (err: unknown) {
      recordError(err, 'Error al marcar como pagado');
      throw err;
    }
  }

  async function recordPayment(
    billId: string,
    shareId: string,
    payload: CreateSettlementInput,
  ): Promise<void> {
    const householdId = activeHouseholdId.value;
    if (!householdId) return;
    error.value = null;
    try {
      await SharedExpenseService.recordPayment(
        householdId,
        billId,
        shareId,
        payload,
        token(),
      );
      await refreshHousehold();
    } catch (err: unknown) {
      recordError(err, 'Error al registrar el pago');
      throw err;
    }
  }

  async function confirmSettlement(
    settlementId: string,
    payload: ConfirmSettlementInput = {},
  ): Promise<void> {
    error.value = null;
    try {
      await SharedExpenseService.confirmSettlement(
        settlementId,
        payload,
        token(),
      );
      await refreshHousehold();
    } catch (err: unknown) {
      recordError(err, 'Error al confirmar el pago');
      throw err;
    }
  }

  async function rejectSettlement(
    settlementId: string,
    payload: RejectSettlementInput = {},
  ): Promise<void> {
    error.value = null;
    try {
      await SharedExpenseService.rejectSettlement(
        settlementId,
        payload,
        token(),
      );
      await refreshHousehold();
    } catch (err: unknown) {
      recordError(err, 'Error al rechazar el pago');
      throw err;
    }
  }

  return {
    households,
    activeHouseholdId,
    activeHousehold,
    members,
    receivedInvitations,
    sentInvitations,
    templates,
    bills,
    shares,
    settlements,
    balances,
    computedBalances,
    sharedReminders,
    pendingInvitationCount,
    isLoading,
    error,
    initialize,
    fetchHouseholds,
    fetchReceivedInvitations,
    loadHouseholdData,
    refreshHousehold,
    selectHousehold,
    createHousehold,
    inviteByEmail,
    cancelInvitation,
    acceptInvitation,
    declineInvitation,
    removeMember,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    createBill,
    confirmPeriod,
    updateBill,
    updateBillPayerCategory,
    voidBill,
    markPaid,
    recordPayment,
    confirmSettlement,
    rejectSettlement,
  };
});
