import "server-only";
import { and, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { db, transactionMetadata, transactions } from "@horizon/db";
import { recomputeAccountBalances } from "@/modules/accounts/queries";

export interface LegacyReviewStateResult {
  /** `imported` / `reviewed` rows moved to `posted`. */
  posted: number;
  /** Provider rows that were held `pending` as a suspected duplicate, now posted. */
  releasedDuplicates: number;
  /** Legacy rows (no provider id) excluded because a provider row replaced them. */
  rejectedLegacy: number;
}

/**
 * Bring rows written under the old review inbox in line with PRD R10.
 *
 * Not wired to any deploy step or job: it is run on purpose, per user, once
 * someone has looked at what it would touch. It is idempotent — a second run
 * finds nothing left to change.
 *
 * - `imported` and `reviewed` become `posted`. Both already counted toward the
 *   balance, so this changes no number, only the label.
 * - A provider row held `pending` because it looked like a duplicate is posted:
 *   the bank is the source of truth for what it sent. When the row it was held
 *   against has no provider id (old manual entry or CSV), that legacy row is the
 *   one excluded, exactly as the sync now does for new rows. When the original
 *   is another provider row, both are real movements and both stay.
 * - Everything else is left alone: a provider `pending` row without the flag is
 *   an unsettled bank authorization the next sync will settle (R3), and a
 *   `pending` row without a provider id is a recurring draft or a hand-made
 *   entry from before R10 that a person should decide on.
 */
export async function settleLegacyReviewStates(userId: string): Promise<LegacyReviewStateResult> {
  return db.transaction(async (trx) => {
    const touched = new Set<string>();

    const held = await trx
      .select({
        id: transactions.id,
        accountId: transactions.accountId,
        transferAccountId: transactions.transferAccountId,
        originalId: transactions.suspectedDuplicateOfId,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          isNull(transactions.deletedAt),
          eq(transactions.status, "pending"),
          isNotNull(transactions.externalId),
          isNotNull(transactions.suspectedDuplicateOfId),
        ),
      );

    let rejectedLegacy = 0;
    for (const row of held) {
      await trx
        .update(transactions)
        .set({ status: "posted", suspectedDuplicateOfId: null })
        .where(eq(transactions.id, row.id));
      touched.add(row.accountId);
      if (row.transferAccountId) touched.add(row.transferAccountId);

      const [legacy] = await trx
        .update(transactions)
        .set({ status: "rejected", suspectedDuplicateOfId: row.id })
        .where(
          and(
            eq(transactions.id, row.originalId!),
            eq(transactions.userId, userId),
            isNull(transactions.externalId),
            isNull(transactions.deletedAt),
            ne(transactions.status, "rejected"),
          ),
        )
        .returning({
          id: transactions.id,
          accountId: transactions.accountId,
          transferAccountId: transactions.transferAccountId,
        });
      if (legacy) {
        rejectedLegacy += 1;
        touched.add(legacy.accountId);
        if (legacy.transferAccountId) touched.add(legacy.transferAccountId);
        await trx
          .insert(transactionMetadata)
          .values({ transactionId: legacy.id, key: "open_finance.superseded_by", value: row.id })
          .onConflictDoUpdate({
            target: [transactionMetadata.transactionId, transactionMetadata.key],
            set: { value: sql`excluded.value` },
          });
      }
    }

    const relabelled = await trx
      .update(transactions)
      .set({ status: "posted" })
      .where(
        and(
          eq(transactions.userId, userId),
          isNull(transactions.deletedAt),
          inArray(transactions.status, ["imported", "reviewed"]),
        ),
      )
      .returning({ id: transactions.id });

    if (touched.size > 0) await recomputeAccountBalances([...touched], trx);

    return { posted: relabelled.length, releasedDuplicates: held.length, rejectedLegacy };
  });
}
