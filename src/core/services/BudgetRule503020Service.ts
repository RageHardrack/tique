import { ZonedCalendar } from './ZonedCalendar';
import type { Budget } from '../entities/Budget';
import type { Transaction } from '../entities/Transaction';
import type { SupportedCurrency } from '../entities/Account';
import type { Category, BudgetGroup } from '../entities/Category';
import { MonthlySpendingService } from './MonthlySpendingService';
import { CurrencyConverter, type ExchangeRates } from './CurrencyConverter';

export interface GroupCategoryBreakdown {
  category: Category;
  spent: number;
  budgeted: number;
  percentageOfIncome: number;
}

export interface BudgetPillarSummary {
  targetPercentage: number;
  targetAmount: number;
  actualSpent: number;
  budgetedAmount: number;
  actualPercentage: number;
  status: 'HEALTHY' | 'WARNING' | 'OVER_BUDGET';
  categories: GroupCategoryBreakdown[];
}

export interface BudgetRule503020Report {
  year: number;
  month: number;
  totalIncome: number;
  totalExpense: number;
  incomeBasis: 'ACTUAL' | 'EXPECTED';
  expectedIncome: number;
  needs: BudgetPillarSummary;
  wants: BudgetPillarSummary;
  savings: BudgetPillarSummary;
  unassigned: {
    actualSpent: number;
    budgetedAmount: number;
    categories: GroupCategoryBreakdown[];
  };
  fixedExpensesBreakdown: GroupCategoryBreakdown[];
}

export interface Calculate503020Params {
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  year: number;
  month: number; // 1-12
  /** IANA zone of the session user (`user.timezone ?? 'UTC'`). */
  timezone?: string | null;
  /** Expected income of the selected month in `baseCurrency` (D8). */
  expectedIncome?: number;
  /**
   * Base currency of the report (D8). When omitted the rule keeps the
   * pre-slice-3 raw sums, so legacy callers and single-currency fixtures do
   * not change.
   */
  baseCurrency?: SupportedCurrency;
  accountsCurrencyMap?: Record<string, string>;
  convertFn?: (
    amount: number,
    fromCurrency: string,
    toCurrency: SupportedCurrency,
  ) => number;
  /** Live rate table of the exchange-rates store; defaults only as a fallback. */
  exchangeRates?: ExchangeRates;
}

function pad(value: number, length = 2): string {
  return value.toString().padStart(length, '0');
}

export class BudgetRule503020Service {
  static calculate(params: Calculate503020Params): BudgetRule503020Report {
    const {
      transactions,
      categories,
      budgets,
      year,
      month,
      timezone,
      expectedIncome: suppliedExpectedIncome,
      baseCurrency,
      accountsCurrencyMap = {},
      convertFn,
      exchangeRates,
    } = params;

    const convertBudgetAmount = (budget: Budget): number => {
      if (!baseCurrency || !convertFn) return budget.amount;
      return convertFn(budget.amount, budget.currency || 'USD', baseCurrency);
    };

    const convertTransactionAmount = (transaction: Transaction): number => {
      if (!baseCurrency) return transaction.amount;
      const sourceCurrency =
        accountsCurrencyMap[transaction.accountId] || 'USD';
      return CurrencyConverter.convertTransactionRow(
        transaction,
        sourceCurrency,
        baseCurrency,
        exchangeRates,
      );
    };

    // Build budget map (categoryId -> amount), converted to the base currency (D8)
    const budgetMap = new Map<string, number>();
    budgets.forEach((b) => budgetMap.set(b.categoryId, convertBudgetAmount(b)));

    // Transactions of the requested month in the session user zone (S1)
    const monthTransactions = MonthlySpendingService.filterByMonth(
      transactions,
      year,
      month,
      timezone,
    );

    let totalIncome = 0;
    let totalExpense = 0;

    // Track spent per category
    const spentByCategory = new Map<string, number>();

    for (const tx of monthTransactions) {
      if (tx.type === 'INCOME') {
        totalIncome += convertTransactionAmount(tx);
      } else if (tx.type === 'EXPENSE') {
        const amount = convertTransactionAmount(tx);
        totalExpense += amount;
        if (tx.categoryId) {
          spentByCategory.set(
            tx.categoryId,
            (spentByCategory.get(tx.categoryId) || 0) + amount,
          );
        }
      } else if (tx.type === 'REIMBURSEMENT') {
        const amount = convertTransactionAmount(tx);
        totalExpense -= amount;
        if (tx.categoryId) {
          spentByCategory.set(
            tx.categoryId,
            (spentByCategory.get(tx.categoryId) || 0) - amount,
          );
        }
      }
    }

    // D8: actual income in the current/past month when it exists; expected
    // income for future months and as the fallback when there is no actual.
    const monthKey = `${pad(year, 4)}-${pad(month)}`;
    const currentMonthKey = ZonedCalendar.monthKey(new Date(), timezone).key;
    const expectedIncome = suppliedExpectedIncome ?? 0;
    const incomeBasis: 'ACTUAL' | 'EXPECTED' =
      monthKey <= currentMonthKey && totalIncome > 0 ? 'ACTUAL' : 'EXPECTED';
    const incomeBase = incomeBasis === 'ACTUAL' ? totalIncome : expectedIncome;

    const needsCategories: GroupCategoryBreakdown[] = [];
    const wantsCategories: GroupCategoryBreakdown[] = [];
    const savingsCategories: GroupCategoryBreakdown[] = [];
    const unassignedCategories: GroupCategoryBreakdown[] = [];

    for (const cat of categories) {
      if (cat.type !== 'EXPENSE') continue;
      const spent = spentByCategory.get(cat.id) || 0;
      const budgeted = budgetMap.get(cat.id) || 0;
      const group: BudgetGroup = cat.budgetGroup || 'UNASSIGNED';

      const breakdown: GroupCategoryBreakdown = {
        category: cat,
        spent,
        budgeted,
        percentageOfIncome: incomeBase > 0 ? (spent / incomeBase) * 100 : 0,
      };

      if (group === 'NEEDS') {
        needsCategories.push(breakdown);
      } else if (group === 'WANTS') {
        wantsCategories.push(breakdown);
      } else if (group === 'SAVINGS') {
        savingsCategories.push(breakdown);
      } else {
        if (spent > 0 || budgeted > 0) {
          unassignedCategories.push(breakdown);
        }
      }
    }

    const sumSpent = (list: GroupCategoryBreakdown[]) =>
      list.reduce((acc, item) => acc + item.spent, 0);
    const sumBudgeted = (list: GroupCategoryBreakdown[]) =>
      list.reduce((acc, item) => acc + item.budgeted, 0);

    const needsSpent = sumSpent(needsCategories);
    const needsBudgeted = sumBudgeted(needsCategories);
    const needsTarget = incomeBase * 0.5;
    const needsPercentage =
      incomeBase > 0 ? (needsSpent / incomeBase) * 100 : 0;
    const needsStatus =
      needsPercentage <= 50
        ? 'HEALTHY'
        : needsPercentage <= 55
          ? 'WARNING'
          : 'OVER_BUDGET';

    const wantsSpent = sumSpent(wantsCategories);
    const wantsBudgeted = sumBudgeted(wantsCategories);
    const wantsTarget = incomeBase * 0.3;
    const wantsPercentage =
      incomeBase > 0 ? (wantsSpent / incomeBase) * 100 : 0;
    const wantsStatus =
      wantsPercentage <= 30
        ? 'HEALTHY'
        : wantsPercentage <= 35
          ? 'WARNING'
          : 'OVER_BUDGET';

    const savingsSpent = sumSpent(savingsCategories);
    const savingsBudgeted = sumBudgeted(savingsCategories);
    const savingsTarget = incomeBase * 0.2;
    const savingsPercentage =
      incomeBase > 0 ? (savingsSpent / incomeBase) * 100 : 0;
    const savingsStatus = savingsPercentage >= 20 ? 'HEALTHY' : 'WARNING';

    const unassignedSpent = sumSpent(unassignedCategories);
    const unassignedBudgeted = sumBudgeted(unassignedCategories);

    const fixedExpensesBreakdown = [...needsCategories]
      .filter((item) => item.spent > 0 || item.budgeted > 0)
      .sort((a, b) => b.spent - a.spent);

    return {
      year,
      month,
      totalIncome,
      totalExpense,
      incomeBasis,
      expectedIncome,
      needs: {
        targetPercentage: 50,
        targetAmount: needsTarget,
        actualSpent: needsSpent,
        budgetedAmount: needsBudgeted,
        actualPercentage: needsPercentage,
        status: needsStatus,
        categories: needsCategories,
      },
      wants: {
        targetPercentage: 30,
        targetAmount: wantsTarget,
        actualSpent: wantsSpent,
        budgetedAmount: wantsBudgeted,
        actualPercentage: wantsPercentage,
        status: wantsStatus,
        categories: wantsCategories,
      },
      savings: {
        targetPercentage: 20,
        targetAmount: savingsTarget,
        actualSpent: savingsSpent,
        budgetedAmount: savingsBudgeted,
        actualPercentage: savingsPercentage,
        status: savingsStatus,
        categories: savingsCategories,
      },
      unassigned: {
        actualSpent: unassignedSpent,
        budgetedAmount: unassignedBudgeted,
        categories: unassignedCategories,
      },
      fixedExpensesBreakdown,
    };
  }
}
