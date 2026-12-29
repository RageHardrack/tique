import type { Loan } from '../entities/Loan';
import { ZonedCalendar } from './ZonedCalendar';
import type { Budget } from '../entities/Budget';
import type { SavingsGoal } from '../entities/Goal';
import type { Category } from '../entities/Category';
import { RecurrenceExpander } from './RecurrenceExpander';
import type { Transaction } from '../entities/Transaction';
import type { Subscription } from '../entities/Subscription';
import { MonthlySpendingService } from './MonthlySpendingService';
import type { RecurringIncome } from '../entities/RecurringIncome';
import { SplitCalculator } from './SplitCalculator';
import type {
  SharedBill,
  SharedBillTemplate,
} from '../entities/SharedExpense';
import type { Account, SupportedCurrency } from '../entities/Account';
import { CurrencyConverter, type ExchangeRates } from './CurrencyConverter';

export interface MonthlyPlanParams {
  year: number;
  month: number;
  timezone?: string | null;
  baseCurrency: SupportedCurrency;
  accountsCurrencyMap: Record<string, string>;
  convertFn: (amount: number, from: string, to: SupportedCurrency) => number;
  /** Live rate table of the exchange-rates store; defaults only as a fallback. */
  exchangeRates?: ExchangeRates;
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  budgets: Budget[];
  subscriptions: Subscription[];
  recurringIncomes: RecurringIncome[];
  goals: SavingsGoal[];
  loans: Loan[];
  sharedTemplates?: SharedBillTemplate[];
  sharedBills?: SharedBill[];
  userId?: string;
}

export interface MonthlyPlanExpectedIncomeParams {
  year: number;
  month: number;
  timezone?: string | null;
  baseCurrency: SupportedCurrency;
  accountsCurrencyMap: Record<string, string>;
  convertFn: (amount: number, from: string, to: SupportedCurrency) => number;
  /** Live rate table of the exchange-rates store; defaults only as a fallback. */
  exchangeRates?: ExchangeRates;
  transactions: Transaction[];
  recurringIncomes: RecurringIncome[];
}

export interface PlanLine {
  key: string;
  label: string;
  currency: string;
  occurrences: number;
  planned: number;
  actual: number | null;
  deviation: number | null;
  isEstimated?: boolean;
  warning?:
    | 'SUBSCRIPTIONS_EXCEED_BUDGET'
    | 'SHARED_SHARES_EXCEED_BUDGET';
}

export interface PlanSection {
  totalPlanned: number;
  totalActual: number | null;
  totalDeviation: number | null;
  lines: PlanLine[];
}

export interface MonthlyPlanReport {
  year: number;
  month: number;
  currency: SupportedCurrency;
  expectedIncome: PlanSection;
  categoryCommitments: PlanSection;
  loanInstallments: PlanSection;
  cardPayments: PlanSection;
  plannedSavings: PlanSection;
  summary: {
    expectedIncome: number;
    actualIncome: number;
    fixedAndBudgeted: number;
    loanInstallments: number;
    plannedSavings: number;
    freeForUnforeseen: number;
    isDeficit: boolean;
  };
}

export interface MonthlyPlanCategorySources {
  budgetByCategory: Record<string, number>;
  subscriptionsByCategory: Record<string, number>;
  sharedSharesByCategory: Record<string, number>;
}

interface CollectedCategorySources extends MonthlyPlanCategorySources {
  uncategorizedSubscriptions: number;
  uncategorizedSharedShares: number;
  expenseCategories: Map<string, Category>;
  expenseCategoryOrder: string[];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function pad(value: number, length = 2): string {
  return value.toString().padStart(length, '0');
}

/**
 * The Plan tab's engine (D3, D4, D6, D9, D10, D11). Pure TypeScript: no Vue,
 * no store, no Pinia. Every money figure is expressed in `baseCurrency`;
 * components are rounded to 2 decimals before summing and the total is rounded
 * again. Card bills are an informational reminder only: they enter no total
 * and are never subtracted from `freeForUnforeseen`.
 */
export class MonthlyPlanService {
  static calculate(params: MonthlyPlanParams): MonthlyPlanReport {
    const { year, month, baseCurrency } = params;
    const prefix = this.monthPrefix(year, month);

    const expectedIncome = this.buildExpectedIncome(params, prefix);
    const categoryCommitments = this.buildCategoryCommitments(params, prefix);
    const loanInstallments = this.buildLoanInstallments(params, prefix);
    const cardPayments = this.buildCardPayments(params, prefix);
    const plannedSavings = this.buildPlannedSavings(params);

    const expectedIncomeTotal = expectedIncome.totalPlanned;
    const fixedAndBudgeted = categoryCommitments.totalPlanned;
    const loanTotal = loanInstallments.totalPlanned;
    const plannedSavingsTotal = plannedSavings.totalPlanned;
    const freeForUnforeseen = round2(
      expectedIncomeTotal - fixedAndBudgeted - loanTotal - plannedSavingsTotal,
    );

    return {
      year,
      month,
      currency: baseCurrency,
      expectedIncome,
      categoryCommitments,
      loanInstallments,
      cardPayments,
      plannedSavings,
      summary: {
        expectedIncome: expectedIncomeTotal,
        actualIncome: expectedIncome.totalActual ?? 0,
        fixedAndBudgeted,
        loanInstallments: loanTotal,
        plannedSavings: plannedSavingsTotal,
        freeForUnforeseen,
        isDeficit: freeForUnforeseen < 0,
      },
    };
  }

  /**
   * The plan's expected income total for one month in the base currency, so
   * the 50/30/20 panel uses the same figure as the Plan tab.
   */
  static expectedIncome(params: MonthlyPlanExpectedIncomeParams): number {
    return this.buildExpectedIncome(
      params,
      this.monthPrefix(params.year, params.month),
    ).totalPlanned;
  }

  /**
   * The per-category budget and subscription floor of the month, in the base
   * currency, so the view can show the two columns behind D3's `max` without
   * re-implementing the rule.
   */
  static categorySources(
    params: MonthlyPlanParams,
  ): MonthlyPlanCategorySources {
    const collected = this.collectCategorySources(params);

    return {
      budgetByCategory: collected.budgetByCategory,
      subscriptionsByCategory: collected.subscriptionsByCategory,
      sharedSharesByCategory: collected.sharedSharesByCategory,
    };
  }

  private static buildExpectedIncome(
    params: MonthlyPlanExpectedIncomeParams,
    prefix: string,
  ): PlanSection {
    const {
      year,
      month,
      timezone,
      baseCurrency,
      accountsCurrencyMap,
      exchangeRates,
      convertFn,
      transactions,
      recurringIncomes,
    } = params;

    const incomeTransactions = transactions.filter(
      (tx) => tx.type === 'INCOME' && this.isInMonth(tx.date, prefix, timezone),
    );

    const lines: PlanLine[] = recurringIncomes
      .filter((income) => income.isActive)
      .map((income) => {
        const occurrences = RecurrenceExpander.expandInMonth(
          income,
          year,
          month,
          timezone,
        ).length;
        const currency = income.currency || 'USD';
        const planned = round2(
          convertFn(occurrences * income.amount, currency, baseCurrency),
        );
        const actual = round2(
          incomeTransactions
            .filter((tx) => tx.recurringIncomeId === income.id)
            .reduce(
              (sum, tx) =>
                sum +
                this.actualTransactionAmount(
                  tx,
                  baseCurrency,
                  accountsCurrencyMap,
                  exchangeRates,
                ),
              0,
            ),
        );

        return {
          key: income.id,
          label: income.name,
          currency,
          occurrences,
          planned,
          actual,
          deviation: round2(actual - planned),
          isEstimated: income.isEstimated,
        };
      });

    const totalPlanned = round2(
      lines.reduce((sum, line) => sum + line.planned, 0),
    );
    const totalActual = round2(
      incomeTransactions.reduce(
        (sum, tx) =>
          sum +
          this.actualTransactionAmount(
            tx,
            baseCurrency,
            accountsCurrencyMap,
            exchangeRates,
          ),
        0,
      ),
    );

    return {
      totalPlanned,
      totalActual,
      totalDeviation: round2(totalActual - totalPlanned),
      lines,
    };
  }

  private static buildCategoryCommitments(
    params: MonthlyPlanParams,
    prefix: string,
  ): PlanSection {
    const {
      year,
      month,
      timezone,
      baseCurrency,
      accountsCurrencyMap,
      exchangeRates,
      convertFn,
      transactions,
    } = params;
    const sources = this.collectCategorySources(params);
    const spentByCategory = MonthlySpendingService.sumExpensesByCategory({
      transactions,
      year,
      month,
      timezone,
      baseCurrency,
      accountsCurrencyMap,
      convertFn,
      exchangeRates,
    });

    const categoryIds = new Set([
      ...Object.keys(sources.budgetByCategory),
      ...Object.keys(sources.subscriptionsByCategory),
      ...Object.keys(sources.sharedSharesByCategory),
    ]);

    const lines: PlanLine[] = sources.expenseCategoryOrder
      .filter((categoryId) => categoryIds.has(categoryId))
      .map((categoryId) => {
        const budget = sources.budgetByCategory[categoryId] ?? 0;
        const subscriptionsDue =
          sources.subscriptionsByCategory[categoryId] ?? 0;
        const sharedShareDue =
          sources.sharedSharesByCategory[categoryId] ?? 0;
        const planned = round2(
          Math.max(budget, subscriptionsDue, sharedShareDue),
        );
        const actual = round2(spentByCategory[categoryId] ?? 0);
        const line: PlanLine = {
          key: categoryId,
          label: sources.expenseCategories.get(categoryId)?.name ?? 'Categoría',
          currency: baseCurrency,
          occurrences: 0,
          planned,
          actual,
          deviation: round2(actual - planned),
        };

        if (subscriptionsDue > budget) {
          line.warning = 'SUBSCRIPTIONS_EXCEED_BUDGET';
        } else if (sharedShareDue > budget) {
          line.warning = 'SHARED_SHARES_EXCEED_BUDGET';
        }

        return line;
      });

    const uncategorizedTransactions = transactions.filter(
      (tx) =>
        (tx.type === 'EXPENSE' || tx.type === 'REIMBURSEMENT') &&
        !tx.categoryId &&
        this.isInMonth(tx.date, prefix, timezone),
    );
    const uncategorizedActual = round2(
      uncategorizedTransactions.reduce(
        (sum, tx) =>
          sum +
          (tx.type === 'REIMBURSEMENT' ? -1 : 1) *
            this.actualTransactionAmount(
              tx,
              baseCurrency,
              accountsCurrencyMap,
              exchangeRates,
            ),
        0,
      ),
    );
    const uncategorizedSubscriptions = sources.uncategorizedSubscriptions;
    const uncategorizedShared = sources.uncategorizedSharedShares;
    const uncategorizedPlanned = round2(
      Math.max(uncategorizedSubscriptions, uncategorizedShared),
    );

    if (
      uncategorizedSubscriptions > 0 ||
      uncategorizedShared > 0 ||
      uncategorizedTransactions.length > 0
    ) {
      lines.push({
        key: '__uncategorized__',
        label:
          uncategorizedSubscriptions > 0
            ? 'Suscripciones sin categoría'
            : 'Sin categoría',
        currency: baseCurrency,
        occurrences: 0,
        planned: uncategorizedPlanned,
        actual: uncategorizedActual,
        deviation: round2(uncategorizedActual - uncategorizedPlanned),
      });
    }

    const totalPlanned = round2(
      lines.reduce((sum, line) => sum + line.planned, 0),
    );
    const totalActual = round2(
      lines.reduce((sum, line) => sum + (line.actual ?? 0), 0),
    );

    return {
      totalPlanned,
      totalActual,
      totalDeviation: round2(totalActual - totalPlanned),
      lines,
    };
  }

  private static buildLoanInstallments(
    params: MonthlyPlanParams,
    prefix: string,
  ): PlanSection {
    const { timezone, baseCurrency, convertFn, loans } = params;
    const lines: PlanLine[] = [];

    for (const loan of loans) {
      if (loan.type !== 'BORROWED') continue;
      if (loan.status === 'PAID' || loan.status === 'CANCELLED') continue;

      const currency = loan.currency || 'USD';
      const installments = Array.isArray(loan.installments)
        ? loan.installments
        : [];
      let planned = 0;
      let include = false;

      if (installments.length > 0) {
        const dueInstallments = installments.filter(
          (installment) =>
            (installment.status === 'PENDIENTE' ||
              installment.status === 'VENCIDA') &&
            this.isInMonth(installment.dueDate, prefix, timezone),
        );

        if (dueInstallments.length > 0) {
          include = true;
          planned = round2(
            dueInstallments.reduce(
              (sum, installment) =>
                sum + convertFn(installment.amount, currency, baseCurrency),
              0,
            ),
          );
        }
      } else if (
        loan.dueDate &&
        this.isInMonth(loan.dueDate, prefix, timezone)
      ) {
        include = true;
        planned = round2(
          convertFn(loan.remainingAmount || 0, currency, baseCurrency),
        );
      }

      if (!include) continue;

      const actual = round2(
        (loan.payments ?? [])
          .filter((payment) => this.isInMonth(payment.date, prefix, timezone))
          .reduce(
            (sum, payment) =>
              sum + convertFn(payment.amount, currency, baseCurrency),
            0,
          ),
      );

      lines.push({
        key: loan.id,
        label: loan.personName,
        currency,
        occurrences: 0,
        planned,
        actual,
        deviation: round2(actual - planned),
      });
    }

    const totalPlanned = round2(
      lines.reduce((sum, line) => sum + line.planned, 0),
    );
    const totalActual = round2(
      lines.reduce((sum, line) => sum + (line.actual ?? 0), 0),
    );

    return {
      totalPlanned,
      totalActual,
      totalDeviation: round2(totalActual - totalPlanned),
      lines,
    };
  }

  private static buildCardPayments(
    params: MonthlyPlanParams,
    prefix: string,
  ): PlanSection {
    const {
      year,
      month,
      timezone,
      baseCurrency,
      accountsCurrencyMap,
      exchangeRates,
      convertFn,
      transactions,
      accounts,
    } = params;
    const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const lines: PlanLine[] = [];

    for (const account of accounts) {
      if (account.type !== 'CREDIT_CARD') continue;

      const dueDay = account.paymentDueDay ?? null;
      if (dueDay !== null && (dueDay < 1 || dueDay > lastDayOfMonth)) continue;

      const accountCurrency = account.currency || 'USD';
      const cardTransfers = transactions.filter(
        (tx) =>
          tx.type === 'TRANSFER' && tx.destinationAccountId === account.id,
      );
      const priorTransfers = cardTransfers.filter((tx) =>
        this.isBeforeMonth(tx.date, prefix, timezone),
      );
      const monthTransfers = cardTransfers.filter((tx) =>
        this.isInMonth(tx.date, prefix, timezone),
      );

      let planned = 0;
      if (dueDay !== null) {
        const priorExpenses = transactions.filter(
          (tx) =>
            tx.type === 'EXPENSE' &&
            tx.accountId === account.id &&
            this.isBeforeMonth(tx.date, prefix, timezone),
        );
        const expensesTotal = priorExpenses.reduce(
          (sum, tx) =>
            sum +
            this.actualTransactionAmount(
              tx,
              baseCurrency,
              accountsCurrencyMap,
              exchangeRates,
              accountCurrency,
            ),
          0,
        );
        const transfersTotal = priorTransfers.reduce(
          (sum, tx) =>
            sum +
            this.cardTransferAmount(
              tx,
              baseCurrency,
              accountCurrency,
              convertFn,
            ),
          0,
        );
        planned = round2(Math.max(0, expensesTotal - transfersTotal));
      }

      const actual = round2(
        monthTransfers.reduce(
          (sum, tx) =>
            sum +
            this.cardTransferAmount(
              tx,
              baseCurrency,
              accountCurrency,
              convertFn,
            ),
          0,
        ),
      );

      lines.push({
        key: account.id,
        label: account.name,
        currency: accountCurrency,
        occurrences: 0,
        planned,
        actual,
        deviation: round2(actual - planned),
      });
    }

    const totalPlanned = round2(
      lines.reduce((sum, line) => sum + line.planned, 0),
    );
    const totalActual = round2(
      lines.reduce((sum, line) => sum + (line.actual ?? 0), 0),
    );

    return {
      totalPlanned,
      totalActual,
      totalDeviation: round2(totalActual - totalPlanned),
      lines,
    };
  }

  private static buildPlannedSavings(params: MonthlyPlanParams): PlanSection {
    const { year, month, timezone, baseCurrency, convertFn, goals } = params;

    const lines: PlanLine[] = goals.map((goal) => {
      const currency = goal.currency || 'USD';
      let planned = 0;

      if (!goal.isCompleted && goal.targetDate) {
        const targetKey = ZonedCalendar.dayKey(goal.targetDate, timezone);
        const targetYear = Number(targetKey.slice(0, 4));
        const targetMonth = Number(targetKey.slice(5, 7));

        if (
          Number.isFinite(targetYear) &&
          Number.isFinite(targetMonth) &&
          targetKey.length >= 7
        ) {
          const monthsRemaining =
            (targetYear - year) * 12 + (targetMonth - month) + 1;

          if (monthsRemaining > 0) {
            const remaining = Math.max(
              0,
              goal.targetAmount - goal.currentAmount,
            );
            planned = round2(
              convertFn(remaining / monthsRemaining, currency, baseCurrency),
            );
          }
        }
      }

      return {
        key: goal.id,
        label: goal.name,
        currency,
        occurrences: 0,
        planned,
        actual: null,
        deviation: null,
      };
    });

    const totalPlanned = round2(
      lines.reduce((sum, line) => sum + line.planned, 0),
    );

    return {
      totalPlanned,
      totalActual: null,
      totalDeviation: null,
      lines,
    };
  }

  private static collectCategorySources(
    params: MonthlyPlanParams,
  ): CollectedCategorySources {
    const {
      year,
      month,
      timezone,
      baseCurrency,
      convertFn,
      categories,
      budgets,
      subscriptions,
    } = params;
    const expenseCategories = new Map<string, Category>();
    const expenseCategoryOrder: string[] = [];

    for (const category of categories) {
      if (category.type !== 'EXPENSE') continue;
      if (expenseCategories.has(category.id)) continue;
      expenseCategories.set(category.id, category);
      expenseCategoryOrder.push(category.id);
    }

    const budgetByCategory: Record<string, number> = {};
    for (const budget of budgets) {
      if (!expenseCategories.has(budget.categoryId)) continue;
      const amount = round2(
        convertFn(budget.amount || 0, budget.currency || 'USD', baseCurrency),
      );
      budgetByCategory[budget.categoryId] = round2(
        (budgetByCategory[budget.categoryId] ?? 0) + amount,
      );
    }

    const subscriptionsByCategory: Record<string, number> = {};
    let uncategorizedSubscriptions = 0;

    for (const subscription of subscriptions) {
      if (!subscription.isActive) continue;

      const occurrences = RecurrenceExpander.expandInMonth(
        subscription,
        year,
        month,
        timezone,
      ).length;
      if (occurrences <= 0) continue;

      const amount = round2(
        convertFn(
          occurrences * subscription.amount,
          subscription.currency || 'USD',
          baseCurrency,
        ),
      );
      const categoryId = subscription.categoryId || null;

      if (categoryId && expenseCategories.has(categoryId)) {
        subscriptionsByCategory[categoryId] = round2(
          (subscriptionsByCategory[categoryId] ?? 0) + amount,
        );
      } else {
        uncategorizedSubscriptions = round2(
          uncategorizedSubscriptions + amount,
        );
      }
    }

    const sharedSharesByCategory: Record<string, number> = {};
    let uncategorizedSharedShares = 0;
    const sharedTemplates = params.sharedTemplates ?? [];
    const sharedBills = (params.sharedBills ?? []).filter(
      (bill) => bill.status !== 'VOID',
    );
    const userId = params.userId ?? '';
    const selectedPeriodKey = this.monthPrefix(year, month);

    for (const template of sharedTemplates) {
      if (!template.isActive) continue;
      const occurrences = RecurrenceExpander.expandInMonth(
        template,
        year,
        month,
        timezone,
      ).length;
      if (occurrences <= 0) continue;

      const participant = (template.participants ?? []).find(
        (row) => row.userId === userId,
      );
      if (!participant) continue;

      const confirmedBill = sharedBills.find(
        (bill) =>
          bill.templateId === template.id &&
          bill.periodKey === selectedPeriodKey,
      );
      let amountBase: number;
      if (confirmedBill) {
        const billShare = (confirmedBill.shares ?? []).find(
          (share) => share.userId === userId,
        );
        if (!billShare) continue;
        amountBase = round2(
          convertFn(
            billShare.amount,
            confirmedBill.currency || template.currency || 'USD',
            baseCurrency,
          ),
        );
      } else {
        const shares = SplitCalculator.calculate({
          method: template.splitMethod,
          total: template.estimatedAmount,
          payerUserId: template.payerUserId,
          participants: template.participants,
        });
        const ownShare =
          shares.find((share) => share.userId === userId)?.amount ?? 0;
        if (ownShare <= 0) continue;
        amountBase = round2(
          convertFn(
            occurrences * ownShare,
            template.currency || 'USD',
            baseCurrency,
          ),
        );
      }

      const categoryId =
        participant.categoryId &&
        expenseCategories.has(participant.categoryId)
          ? participant.categoryId
          : null;
      if (categoryId) {
        sharedSharesByCategory[categoryId] = round2(
          (sharedSharesByCategory[categoryId] ?? 0) + amountBase,
        );
      } else {
        uncategorizedSharedShares = round2(
          uncategorizedSharedShares + amountBase,
        );
      }
    }

    return {
      budgetByCategory,
      subscriptionsByCategory,
      sharedSharesByCategory,
      uncategorizedSubscriptions,
      uncategorizedSharedShares,
      expenseCategories,
      expenseCategoryOrder,
    };
  }

  private static actualTransactionAmount(
    transaction: Transaction,
    baseCurrency: SupportedCurrency,
    accountsCurrencyMap: Record<string, string>,
    exchangeRates: ExchangeRates | undefined,
    fallbackCurrency = 'USD',
  ): number {
    const sourceCurrency =
      accountsCurrencyMap[transaction.accountId] || fallbackCurrency;

    return CurrencyConverter.convertTransactionRow(
      transaction,
      sourceCurrency,
      baseCurrency,
      exchangeRates,
    );
  }

  private static cardTransferAmount(
    transaction: Transaction,
    baseCurrency: SupportedCurrency,
    accountCurrency: string,
    convertFn: (amount: number, from: string, to: SupportedCurrency) => number,
  ): number {
    const amount = transaction.destinationAmount ?? transaction.amount;
    return convertFn(amount, accountCurrency, baseCurrency);
  }

  private static monthPrefix(year: number, month: number): string {
    return `${pad(year, 4)}-${pad(month)}`;
  }

  private static isInMonth(
    date: string | null | undefined,
    prefix: string,
    timezone?: string | null,
  ): boolean {
    if (!date) return false;
    const dayKey = ZonedCalendar.dayKey(date, timezone);
    return dayKey.length >= 7 && dayKey.slice(0, 7) === prefix;
  }

  private static isBeforeMonth(
    date: string | null | undefined,
    prefix: string,
    timezone?: string | null,
  ): boolean {
    if (!date) return false;
    const dayKey = ZonedCalendar.dayKey(date, timezone);
    if (!dayKey) return false;
    return dayKey < `${prefix}-01`;
  }
}
