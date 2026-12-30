<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

import { useAuthStore } from '../store/auth';
import AppLayout from '../layouts/AppLayout.vue';
import { useAccountStore } from '../store/accounts';
import { useConfirm } from '../composables/useConfirm';
import { useCategoryStore } from '../store/categories';
import { useExchangeRateStore } from '../store/exchange-rates';
import { ZonedCalendar } from '../../core/services/ZonedCalendar';
import { useSharedExpensesStore } from '../store/shared-expenses';
import UrgentRemindersBanner from '../components/dashboard/UrgentRemindersBanner.vue';
import SharedExpensesBillsTab from '../components/shared-expenses/SharedExpensesBillsTab.vue';
import SharedExpensesBillModal from '../components/shared-expenses/SharedExpensesBillModal.vue';
import SharedExpensesSummaryTab from '../components/shared-expenses/SharedExpensesSummaryTab.vue';
import { SharedExpenseProjectionService } from '../../core/services/SharedExpenseProjectionService';
import SharedExpensesTemplatesTab from '../components/shared-expenses/SharedExpensesTemplatesTab.vue';
import SharedExpensesEditBillModal from '../components/shared-expenses/SharedExpensesEditBillModal.vue';
import SharedExpensesTemplateModal from '../components/shared-expenses/SharedExpensesTemplateModal.vue';
import SharedExpensesHouseholdModal from '../components/shared-expenses/SharedExpensesHouseholdModal.vue';
import SharedExpensesInvitationsTab from '../components/shared-expenses/SharedExpensesInvitationsTab.vue';
import SharedExpensesSettlementModal from '../components/shared-expenses/SharedExpensesSettlementModal.vue';
import SharedExpensesConfirmPeriodModal from '../components/shared-expenses/SharedExpensesConfirmPeriodModal.vue';
import type {
  ConfirmSettlementActionPayload,
  ConfirmSettlementInput,
  CreateSettlementInput,
  CreateSharedBillInput,
  SharedBill,
  SharedBillShare,
  SharedBillTemplate,
  SharedBillTemplateInput,
  Settlement,
} from '../../core/entities/SharedExpense';

type TabKey = 'resumen' | 'gastos' | 'plantillas' | 'invitaciones';
type SettlementMode = 'markPaid' | 'recordPayment' | 'confirm';

const authStore = useAuthStore();
const accountStore = useAccountStore();
const categoryStore = useCategoryStore();
const rateStore = useExchangeRateStore();
const sharedStore = useSharedExpensesStore();
const { confirm: confirmDialog } = useConfirm();

const activeTab = ref<TabKey>('resumen');

const currentUserId = computed(() => authStore.user?.id ?? '');

const tabs: { key: TabKey; label: string }[] = [
  { key: 'resumen', label: 'Resumen' },
  { key: 'gastos', label: 'Gastos' },
  { key: 'plantillas', label: 'Plantillas' },
  { key: 'invitaciones', label: 'Invitaciones' },
];

const periodKey = computed(
  () =>
    ZonedCalendar.monthKey(new Date(), authStore.user?.timezone ?? null).key,
);

function convertFn(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
): number {
  return rateStore.convert(amount, fromCurrency, toCurrency);
}

const projection = computed(() =>
  SharedExpenseProjectionService.project({
    year: Number(periodKey.value.slice(0, 4)),
    month: Number(periodKey.value.slice(5, 7)),
    timezone: authStore.user?.timezone ?? null,
    baseCurrency: rateStore.baseCurrency,
    convertFn,
    templates: sharedStore.templates,
    bills: sharedStore.bills,
    userId: currentUserId.value,
  }),
);

const householdModalOpen = ref(false);
const householdError = ref<string | null>(null);
const billModalOpen = ref(false);
const billModalError = ref<string | null>(null);
const templateModalOpen = ref(false);
const templateModalError = ref<string | null>(null);
const editingTemplate = ref<SharedBillTemplate | null>(null);
const confirmPeriodOpen = ref(false);
const confirmingTemplate = ref<SharedBillTemplate | null>(null);
const confirmPeriodError = ref<string | null>(null);
const editBillOpen = ref(false);
const editingBill = ref<SharedBill | null>(null);
const editBillError = ref<string | null>(null);

const settlementOpen = ref(false);
const settlementMode = ref<SettlementMode>('markPaid');
const settlementBill = ref<SharedBill | null>(null);
const settlementShare = ref<SharedBillShare | null>(null);
const settlementTarget = ref<Settlement | null>(null);
const settlementRemaining = ref<number | null>(null);
const settlementError = ref<string | null>(null);

const inviteMessage = ref<string | null>(null);
const inviteError = ref<string | null>(null);

onMounted(async () => {
  if (!authStore.user?.id) return;
  await Promise.all([
    accountStore.fetchAccounts(authStore.user.id),
    categoryStore.fetchCategories(authStore.user.id),
    sharedStore.initialize(),
  ]);
});

async function handleHouseholdChange(event: Event) {
  const householdId = (event.target as HTMLSelectElement).value;
  if (!householdId) return;
  await sharedStore.selectHousehold(householdId);
  inviteMessage.value = null;
  inviteError.value = null;
}

function openHouseholdModal() {
  householdError.value = null;
  householdModalOpen.value = true;
}

async function handleCreateHousehold(name: string) {
  householdError.value = null;
  try {
    await sharedStore.createHousehold(name);
    householdModalOpen.value = false;
  } catch (err: unknown) {
    householdError.value = (err as Error).message;
  }
}

async function handleInvite(email: string) {
  inviteMessage.value = null;
  inviteError.value = null;
  try {
    await sharedStore.inviteByEmail(email);
    inviteMessage.value = 'Invitación enviada';
  } catch (err: unknown) {
    inviteError.value = (err as Error).message;
  }
}

async function handleAccept(invitationId: string) {
  try {
    await sharedStore.acceptInvitation(invitationId);
  } catch {
    // The store exposes the API error message.
  }
}

async function handleDecline(invitationId: string) {
  try {
    await sharedStore.declineInvitation(invitationId);
  } catch {
    // The store exposes the API error message.
  }
}

async function handleCancelInvitation(invitationId: string) {
  try {
    await sharedStore.cancelInvitation(invitationId);
  } catch {
    // The store exposes the API error message.
  }
}

function openBillModal() {
  billModalError.value = null;
  billModalOpen.value = true;
}

async function handleCreateBill(payload: CreateSharedBillInput) {
  billModalError.value = null;
  try {
    await sharedStore.createBill(payload);
    billModalOpen.value = false;
  } catch (err: unknown) {
    billModalError.value = (err as Error).message;
  }
}

function openTemplateModal(template: SharedBillTemplate | null = null) {
  templateModalError.value = null;
  editingTemplate.value = template;
  templateModalOpen.value = true;
}

async function handleTemplateSubmit(payload: SharedBillTemplateInput) {
  templateModalError.value = null;
  try {
    if (editingTemplate.value) {
      await sharedStore.updateTemplate(editingTemplate.value.id, payload);
    } else {
      await sharedStore.createTemplate(payload);
    }
    templateModalOpen.value = false;
  } catch (err: unknown) {
    templateModalError.value = (err as Error).message;
  }
}

async function handleDeleteTemplate(templateId: string) {
  const confirmed = await confirmDialog({
    title: 'Eliminar plantilla',
    message: '¿Estás seguro de que deseas eliminar esta plantilla?',
    confirmText: 'Eliminar',
    variant: 'danger',
  });
  if (confirmed) {
    try {
      await sharedStore.deleteTemplate(templateId);
    } catch {
      // The store exposes the API error message.
    }
  }
}

function openConfirmPeriod(template: SharedBillTemplate) {
  confirmPeriodError.value = null;
  confirmingTemplate.value = template;
  confirmPeriodOpen.value = true;
}

async function handleConfirmPeriod(payload: {
  periodKey: string;
  amount: number;
  splitMethod?: 'EQUAL' | 'PERCENT' | 'FIXED' | 'SHARES';
  payerUserId?: string;
  participants?: Array<{ userId: string; splitValue?: number | null }>;
}) {
  if (!confirmingTemplate.value) return;
  confirmPeriodError.value = null;
  try {
    await sharedStore.confirmPeriod(confirmingTemplate.value.id, payload);
    confirmPeriodOpen.value = false;
  } catch (err: unknown) {
    confirmPeriodError.value = (err as Error).message;
  }
}

function openEditBill(bill: SharedBill) {
  editBillError.value = null;
  editingBill.value = bill;
  editBillOpen.value = true;
}

async function handleEditBill(payload: { amount: number }) {
  if (!editingBill.value) return;
  editBillError.value = null;
  try {
    await sharedStore.updateBill(editingBill.value.id, payload);
    editBillOpen.value = false;
  } catch (err: unknown) {
    editBillError.value = (err as Error).message;
  }
}

async function handleVoidBill(billId: string) {
  const confirmed = await confirmDialog({
    title: 'Anular gasto',
    message: '¿Estás seguro de que deseas anular este gasto?',
    confirmText: 'Anular',
    variant: 'danger',
  });
  if (!confirmed) return;
  try {
    await sharedStore.voidBill(billId);
  } catch {
    // The store exposes the API error message.
  }
}

async function handleRemoveMember(userId: string) {
  const confirmed = await confirmDialog({
    title: 'Quitar miembro',
    message: '¿Estás seguro de que deseas quitar a este miembro del hogar?',
    confirmText: 'Quitar',
    variant: 'danger',
  });
  if (!confirmed) return;
  try {
    await sharedStore.removeMember(userId);
  } catch {
    // The store exposes the API error message.
  }
}

function findBill(billId: string): SharedBill | null {
  return sharedStore.bills.find((bill) => bill.id === billId) ?? null;
}

function findShare(bill: SharedBill, shareId: string): SharedBillShare | null {
  return bill.shares.find((share) => share.id === shareId) ?? null;
}

function shareRemaining(share: SharedBillShare): number {
  return Math.round((share.amount - share.amountSettled) * 100) / 100;
}

function openMarkPaid(billId: string, shareId: string) {
  const bill = findBill(billId);
  if (!bill) return;
  const share = findShare(bill, shareId);
  if (!share) return;
  settlementMode.value = 'markPaid';
  settlementBill.value = bill;
  settlementShare.value = share;
  settlementTarget.value = null;
  settlementRemaining.value = shareRemaining(share);
  settlementError.value = null;
  settlementOpen.value = true;
}

function openRecordPayment(billId: string, shareId: string) {
  const bill = findBill(billId);
  if (!bill) return;
  const share = findShare(bill, shareId);
  if (!share) return;
  settlementMode.value = 'recordPayment';
  settlementBill.value = bill;
  settlementShare.value = share;
  settlementTarget.value = null;
  settlementRemaining.value = shareRemaining(share);
  settlementError.value = null;
  settlementOpen.value = true;
}

function openConfirmPayment(settlementId: string) {
  for (const bill of sharedStore.bills) {
    const settlement = bill.settlements.find((row) => row.id === settlementId);
    if (!settlement) continue;
    settlementMode.value = 'confirm';
    settlementBill.value = bill;
    settlementShare.value =
      bill.shares.find((share) => share.id === settlement.shareId) ?? null;
    settlementTarget.value = settlement;
    settlementRemaining.value = null;
    settlementError.value = null;
    settlementOpen.value = true;
    return;
  }
}

async function handleSettlementSubmit(
  payload: CreateSettlementInput | ConfirmSettlementActionPayload,
) {
  settlementError.value = null;
  try {
    if (
      settlementMode.value === 'markPaid' &&
      settlementBill.value &&
      settlementShare.value
    ) {
      await sharedStore.markPaid(
        settlementBill.value.id,
        settlementShare.value.id,
        payload as CreateSettlementInput,
      );
    } else if (
      settlementMode.value === 'recordPayment' &&
      settlementBill.value &&
      settlementShare.value
    ) {
      await sharedStore.recordPayment(
        settlementBill.value.id,
        settlementShare.value.id,
        payload as CreateSettlementInput,
      );
    } else if (settlementMode.value === 'confirm' && settlementTarget.value) {
      const action = payload as ConfirmSettlementActionPayload;
      if (settlementBill.value && action.payerCategoryId) {
        await sharedStore.updateBillPayerCategory(
          settlementBill.value.id,
          action.payerCategoryId,
        );
      }
      const confirmPayload: ConfirmSettlementInput = {};
      if (action.creditorAccountId) {
        confirmPayload.creditorAccountId = action.creditorAccountId;
      }
      if (action.exchangeRate !== undefined && action.exchangeRate !== null) {
        confirmPayload.exchangeRate = action.exchangeRate;
      }
      await sharedStore.confirmSettlement(
        settlementTarget.value.id,
        confirmPayload,
      );
    }
    settlementOpen.value = false;
  } catch (err: unknown) {
    settlementError.value = (err as Error).message;
  }
}

async function handleRejectSettlement(settlementId: string) {
  try {
    await sharedStore.rejectSettlement(settlementId, {});
  } catch {
    // The store exposes the API error message.
  }
}
</script>

<template>
  <AppLayout
    title="Gastos compartidos"
    subtitle="Organiza los gastos de tu hogar, reparte partes y liquida lo pendiente."
  >
    <div class="space-y-6">
      <header
        class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div>
          <h2
            class="text-xl font-black text-[#2B4162] dark:text-[#E0DDCF] tracking-tight"
          >
            Gastos compartidos
          </h2>
          <p class="text-sm text-slate-500 dark:text-[#4D7EA8]">
            {{
              sharedStore.activeHousehold?.name ||
              'Selecciona o crea un hogar para comenzar.'
            }}
          </p>
        </div>

        <label
          v-if="sharedStore.households.length > 1"
          class="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300"
        >
          <span>Hogar</span>
          <select
            data-testid="household-selector"
            :value="sharedStore.activeHouseholdId || ''"
            class="min-h-[44px] min-w-[200px] rounded-xl border border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#0f1523] px-3 py-2 text-sm"
            @change="handleHouseholdChange"
          >
            <option
              v-for="household in sharedStore.households"
              :key="household.id"
              :value="household.id"
            >
              {{ household.name }}
            </option>
          </select>
        </label>
      </header>

      <UrgentRemindersBanner
        :reminders="[]"
        :shared-reminders="sharedStore.sharedReminders"
      />

      <div class="flex flex-wrap gap-2" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.key"
          :data-testid="`tab-${tab.key}`"
          class="min-h-[44px] px-4 rounded-xl text-sm font-semibold border transition-all"
          :class="
            activeTab === tab.key
              ? 'bg-[#1B3E9B] text-white border-[#1B3E9B]'
              : 'border-slate-200 dark:border-[#283a59] text-slate-600 dark:text-slate-300'
          "
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
          <span
            v-if="
              tab.key === 'invitaciones' &&
              sharedStore.pendingInvitationCount > 0
            "
            class="ml-1 rounded-full bg-white/20 px-1.5 text-[11px]"
          >
            {{ sharedStore.pendingInvitationCount }}
          </span>
        </button>
      </div>

      <section
        v-if="!sharedStore.isLoading && sharedStore.households.length === 0"
        class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-[#283a59] bg-white dark:bg-[#162032]/50 p-10 text-center space-y-3"
      >
        <p class="text-base font-bold text-slate-900 dark:text-[#f1f5f9]">
          Aún no perteneces a ningún hogar
        </p>
        <button
          type="button"
          data-testid="create-household-btn"
          class="min-h-[44px] px-4 rounded-xl bg-[#1B3E9B] text-white text-sm font-bold"
          @click="openHouseholdModal"
        >
          Crear hogar
        </button>
      </section>

      <template v-else-if="sharedStore.households.length > 0">
        <SharedExpensesSummaryTab
          v-if="activeTab === 'resumen'"
          :members="sharedStore.members"
          :balances="sharedStore.computedBalances"
          :templates="sharedStore.templates"
          :bills="sharedStore.bills"
          :projection="projection"
          :base-currency="rateStore.baseCurrency"
          :current-user-id="currentUserId"
          :convert-fn="convertFn"
          @remove-member="handleRemoveMember"
          @mark-paid="openMarkPaid"
          @record-payment="openRecordPayment"
          @confirm-payment="openConfirmPayment"
          @reject-settlement="handleRejectSettlement"
        />

        <SharedExpensesBillsTab
          v-else-if="activeTab === 'gastos'"
          :bills="sharedStore.bills"
          :templates="sharedStore.templates"
          :members="sharedStore.members"
          :projection="projection"
          :current-user-id="currentUserId"
          :base-currency="rateStore.baseCurrency"
          :convert-fn="convertFn"
          @create="openBillModal"
          @edit-amount="openEditBill"
          @void="handleVoidBill"
          @mark-paid="openMarkPaid"
          @record-payment="openRecordPayment"
          @confirm-payment="openConfirmPayment"
          @reject-settlement="handleRejectSettlement"
        />

        <SharedExpensesTemplatesTab
          v-else-if="activeTab === 'plantillas'"
          :templates="sharedStore.templates"
          :members="sharedStore.members"
          @create="openTemplateModal(null)"
          @edit="openTemplateModal"
          @delete="handleDeleteTemplate"
          @confirm-period="openConfirmPeriod"
        />

        <SharedExpensesInvitationsTab
          v-else
          :received-invitations="sharedStore.receivedInvitations"
          :sent-invitations="sharedStore.sentInvitations"
          :invite-message="inviteMessage"
          :invite-error="inviteError"
          @invite="handleInvite"
          @accept="handleAccept"
          @decline="handleDecline"
          @cancel="handleCancelInvitation"
        />
      </template>

      <p
        v-if="sharedStore.error"
        role="alert"
        class="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium"
      >
        {{ sharedStore.error }}
      </p>
    </div>

    <SharedExpensesHouseholdModal
      v-model:open="householdModalOpen"
      :error="householdError"
      @submit="handleCreateHousehold"
    />

    <SharedExpensesBillModal
      v-model:open="billModalOpen"
      :members="sharedStore.members"
      :current-user-id="currentUserId"
      :default-currency="rateStore.baseCurrency"
      :error="billModalError"
      @submit="handleCreateBill"
    />

    <SharedExpensesTemplateModal
      v-model:open="templateModalOpen"
      :template="editingTemplate"
      :members="sharedStore.members"
      :current-user-id="currentUserId"
      :base-currency="rateStore.baseCurrency"
      :error="templateModalError"
      @submit="handleTemplateSubmit"
    />

    <SharedExpensesConfirmPeriodModal
      v-model:open="confirmPeriodOpen"
      :template="confirmingTemplate"
      :members="sharedStore.members"
      :current-user-id="currentUserId"
      :period-key="periodKey"
      :error="confirmPeriodError"
      @submit="handleConfirmPeriod"
    />

    <SharedExpensesEditBillModal
      v-model:open="editBillOpen"
      :bill="editingBill"
      :error="editBillError"
      @submit="handleEditBill"
    />

    <SharedExpensesSettlementModal
      v-model:open="settlementOpen"
      :mode="settlementMode"
      :bill="settlementBill"
      :share="settlementShare"
      :settlement="settlementTarget"
      :remaining-amount="settlementRemaining"
      :current-user-id="currentUserId"
      :accounts="accountStore.accounts"
      :categories="categoryStore.categories"
      :error="settlementError"
      @submit="handleSettlementSubmit"
    />
  </AppLayout>
</template>
