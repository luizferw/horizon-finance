import "server-only";
import { and, eq, isNull, lte } from "drizzle-orm";
import {
  db,
  recurringTransactions,
  transactionSplits,
  transactions,
} from "@kosh/db";
import { addInterval, todayIso } from "@kosh/domain";
import {
  loadRecurringReconciliation,
  occurrenceIsAccounted,
  reconcileRecurringCore,
} from "./reconcile";

/**
 * Generate draft transactions (status: pending) for every active recurring
 * template that is due. Drafts land in the inbox — nothing posts silently.
 * Runs from the pg-boss job and can be triggered manually.
 *
 * A draft is a projection made visible, not money (PRD R2). So no draft is made
 * for an occurrence a ledger fact already settled — a salary that landed two
 * days early — and re-running after a crash does not draft the same date twice.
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
  const reconciliations = new Map(
    await Promise.all(
      userIds.map(async (userId) => [userId, (await loadRecurringReconciliation(userId, today)).reconciliation] as const),
    ),
  );

  let generated = 0;
  for (const template of due) {
    const reconciliation = reconciliations.get(template.userId)!;
    generated += await db.transaction(async (trx) => {
      let made = 0;
      // Roll forward through any missed periods, generating one draft per period.
      let runDate = template.nextRunDate;
      let guard = 0;
      while (runDate <= today && guard < 24) {
        const alreadyDrafted = await trx
          .select({ id: transactions.id })
          .from(transactions)
          .where(
            and(
              eq(transactions.recurringTransactionId, template.id),
              eq(transactions.date, runDate),
              isNull(transactions.deletedAt),
            ),
          )
          .limit(1);
        // Transfers are never reconciled, so they always draft.
        const settled = template.type !== "transfer" && occurrenceIsAccounted(reconciliation, template.id, runDate);
        if (alreadyDrafted.length === 0 && !settled) {
          const [tx] = await trx
            .insert(transactions)
            .values({
              userId: template.userId,
              accountId: template.accountId,
              transferAccountId: template.transferAccountId,
              type: template.type,
              status: "pending",
              date: runDate,
              amountMinor: template.amountMinor,
              currencyCode: template.currencyCode,
              description: template.description,
              categoryId: template.categoryId,
              recurringTransactionId: template.id,
            })
            .returning();
          await trx.insert(transactionSplits).values({
            transactionId: tx!.id,
            categoryId: template.categoryId,
            amountMinor: template.amountMinor,
            sortOrder: 0,
          });
          made += 1;
        }
        runDate = addInterval(runDate, template.interval);
        guard += 1;
      }
      await trx
        .update(recurringTransactions)
        .set({ nextRunDate: runDate, lastRunDate: today })
        .where(eq(recurringTransactions.id, template.id));
      return made;
    });
  }

  // A draft made on an earlier day may have been overtaken by the bank credit since.
  for (const userId of userIds) await reconcileRecurringCore(userId, today);
  return generated;
}
