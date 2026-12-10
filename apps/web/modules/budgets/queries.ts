import "server-only";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { budgetPeriods, budgets, creditCards, db, transactions } from "@horizon/db";
import { budgetProgress, monthRange, spentInPeriod, todayIso } from "@horizon/domain";
import { getUserSettings } from "@/modules/settings/queries";

export interface BudgetWithProgress {
  id: string;
  name: string;
  color: string | null;
  plannedMinor: number;
  spentMinor: number;
  remainingMinor: number;
  ratio: number;
  isOver: boolean;
  isNearLimit: boolean;
  currencyCode: string;
  categories: Array<{ id: string; name: string; color: string | null }>;
  periodStart: string;
  periodEnd: string;
  /**
   * A planned amount applies this month: the month's own period or, when it
   * has none yet, the latest earlier one carried forward — the same rule the
   * forecast's budget consumption uses.
   */
  hasPeriod: boolean;
  /** The month (YYYY-MM) the planned amount was set for, when carried forward; null when set for this month. */
  carriedFrom: string | null;
  /** How it is paid: "cash" or the card's id. */
  paidWith: string;
  /** "Cash" or the card's name. */
  paidWithLabel: string;
}

/** Budgets with progress for the month containing `monthIso` (default: now). */
export async function listBudgetsWithProgress(
  userId: string,
  monthIso = todayIso(),
): Promise<BudgetWithProgress[]> {
  const { start, end } = monthRange(monthIso);

  const [{ currencyCode: defaultCurrency }, budgetRows, cards] = await Promise.all([
    getUserSettings(userId),
    db.query.budgets.findMany({
      where: and(eq(budgets.userId, userId), eq(budgets.isArchived, false)),
      with: {
        budgetCategories: { with: { category: true } },
        periods: {
          // This month's period or, failing that, the latest before it.
          where: lte(budgetPeriods.periodStart, end),
          orderBy: [desc(budgetPeriods.periodStart)],
          limit: 1,
        },
      },
      orderBy: [asc(budgets.name)],
    }),
    db.query.creditCards.findMany({
      where: eq(creditCards.userId, userId),
      columns: { id: true, name: true },
    }),
  ]);
  const cardName = new Map(cards.map((card) => [card.id, card.name]));

  const allCategoryIds = budgetRows.flatMap((b) =>
    b.budgetCategories.map((bc) => bc.categoryId),
  );
  const spendRows =
    allCategoryIds.length === 0
      ? []
      : await db.query.transactions.findMany({
          where: and(
            eq(transactions.userId, userId),
            gte(transactions.date, start),
            lte(transactions.date, end),
            inArray(transactions.categoryId, allCategoryIds),
          ),
          columns: {
            amountMinor: true,
            date: true,
            categoryId: true,
            status: true,
            type: true,
            currencyCode: true,
          },
        });

  return budgetRows.map((budget) => {
    const period = budget.periods[0];
    const currencyCode = period?.currencyCode ?? defaultCurrency;
    const categoryIds = new Set(budget.budgetCategories.map((bc) => bc.categoryId));
    // Spending counts whether or not an amount was planned.
    const spent = spentInPeriod(spendRows, categoryIds, start, end, currencyCode);
    const planned = period?.plannedAmountMinor ?? 0;
    const progress = budgetProgress(planned, spent);
    return {
      id: budget.id,
      name: budget.name,
      color: budget.color,
      ...progress,
      plannedMinor: planned,
      currencyCode,
      categories: budget.budgetCategories.map((bc) => ({
        id: bc.category.id,
        name: bc.category.name,
        color: bc.category.color,
      })),
      periodStart: start,
      periodEnd: end,
      hasPeriod: !!period,
      carriedFrom: period && period.periodStart < start ? period.periodStart.slice(0, 7) : null,
      paidWith: budget.paidWith === "card" && budget.paymentCardId ? budget.paymentCardId : "cash",
      paidWithLabel:
        budget.paidWith === "card" && budget.paymentCardId ? (cardName.get(budget.paymentCardId) ?? "Card") : "Cash",
    };
  });
}

/** Past N months of planned vs spent for one budget (reports). */
export async function getBudgetHistory(userId: string, months = 6) {
  const results: Array<{
    month: string;
    budgets: BudgetWithProgress[];
  }> = [];
  const today = todayIso();
  for (let m = months - 1; m >= 0; m--) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - m);
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
    if (iso > today) continue;
    results.push({
      month: iso.slice(0, 7),
      budgets: await listBudgetsWithProgress(userId, iso),
    });
  }
  return results;
}

export async function getBudget(userId: string, id: string) {
  return db.query.budgets.findFirst({
    where: and(eq(budgets.id, id), eq(budgets.userId, userId)),
    with: {
      budgetCategories: { with: { category: true } },
      periods: { orderBy: [asc(budgetPeriods.periodStart)] },
    },
  });
}

/** Archived budgets, so the UI can offer them back. */
export async function listArchivedBudgets(userId: string) {
  return db.query.budgets.findMany({
    where: and(eq(budgets.userId, userId), eq(budgets.isArchived, true)),
    orderBy: [asc(budgets.name)],
  });
}
