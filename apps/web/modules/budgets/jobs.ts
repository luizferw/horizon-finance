import "server-only";
import { eq } from "drizzle-orm";
import { budgetPeriods, budgets, db } from "@horizon/db";
import { monthRange, todayIso } from "@horizon/domain";

/**
 * Job helper (not a server action): ensure every active budget has a period
 * for the current month, copying the latest planned amount forward.
 *
 * "Current" is the month of `today` in the app's time zone (`todayIso` reads
 * the process's local date). The job must therefore be scheduled in that zone:
 * run at 00:15 UTC on the 1st, Brazil was still on the 30th, and the month it
 * ensured was the one already covered.
 */
export async function ensureCurrentBudgetPeriods(today: string = todayIso()): Promise<number> {
  const { start, end } = monthRange(today);
  const all = await db.query.budgets.findMany({
    where: eq(budgets.isArchived, false),
    with: { periods: true },
  });
  let created = 0;
  for (const budget of all) {
    const hasCurrent = budget.periods.some((p) => p.periodStart === start);
    if (hasCurrent) continue;
    const latest = [...budget.periods].sort((a, b) =>
      a.periodStart < b.periodStart ? 1 : -1,
    )[0];
    if (!latest) continue;
    await db.insert(budgetPeriods).values({
      budgetId: budget.id,
      periodStart: start,
      periodEnd: end,
      plannedAmountMinor: latest.plannedAmountMinor,
      currencyCode: latest.currencyCode,
    });
    created += 1;
  }
  return created;
}
