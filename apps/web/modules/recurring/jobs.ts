import "server-only";
import { and, eq, lte } from "drizzle-orm";
import { db, recurringTransactions } from "@horizon/db";
import { addInterval, todayIso } from "@horizon/domain";
import { reconcileRecurringCore } from "./reconcile";

/**
 * Roll every active recurring template that is due forward to its next run
 * date. Nothing is written to `transactions`: a recurring rule is a projection
 * and only the Open Finance sync creates ledger rows (PRD R2, R10). The forecast
 * projects each occurrence from the rule itself, and reconciliation pairs it
 * with the bank row once that arrives. Runs from the pg-boss job.
 *
 * Returns how many occurrences were rolled past.
 */
export async function generateDueRecurringTransactions(): Promise<number> {
  const today = todayIso();
  const due = await db.query.recurringTransactions.findMany({
    where: and(
      eq(recurringTransactions.isActive, true),
      lte(recurringTransactions.nextRunDate, today),
    ),
  });

  const userIds = [...new Set(due.map((template) => template.userId))];

  let advanced = 0;
  for (const template of due) {
    // `once` is a bill's cadence; the shared enum allows it, recurring validators never write it.
    if (template.interval === "once") continue;
    let runDate = template.nextRunDate;
    let guard = 0;
    while (runDate <= today && guard < 24) {
      runDate = addInterval(runDate, template.interval);
      guard += 1;
    }
    await db
      .update(recurringTransactions)
      .set({ nextRunDate: runDate, lastRunDate: today })
      .where(eq(recurringTransactions.id, template.id));
    advanced += guard;
  }

  // Settle the occurrences that bank rows have paid since the last run.
  for (const userId of userIds) await reconcileRecurringCore(userId, today);
  return advanced;
}
