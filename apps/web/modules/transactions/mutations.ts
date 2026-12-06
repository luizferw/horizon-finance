"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, transactionSplits, transactions } from "@horizon/db";
import { requireUser } from "@/lib/session";
import { ApiError } from "@/modules/shared/api";
import { logAudit } from "@/modules/shared/audit";
import { assertCategoriesOwned } from "@/modules/shared/ownership";
import { recomputeAccountBalances } from "@/modules/accounts/queries";
import {
  bulkIdsSchema,
  updateTransactionSchema,
  type UpdateTransactionInput,
} from "./validators";

function revalidateLedger() {
  revalidatePath("/overview");
  revalidatePath("/transactions");
  revalidatePath("/accounts");
}

async function ownedTransactions(userId: string, ids: string[]) {
  return db.query.transactions.findMany({
    where: and(
      inArray(transactions.id, ids),
      eq(transactions.userId, userId),
      isNull(transactions.deletedAt),
    ),
  });
}

function affectedAccounts(
  rows: Array<{ accountId: string; transferAccountId: string | null }>,
): string[] {
  const ids = new Set<string>();
  for (const row of rows) {
    ids.add(row.accountId);
    if (row.transferAccountId) ids.add(row.transferAccountId);
  }
  return [...ids];
}

export async function updateTransactionCore(
  userId: string,
  id: string,
  input: UpdateTransactionInput,
) {
  const data = updateTransactionSchema.parse(input);

  const [existing] = await ownedTransactions(userId, [id]);
  if (!existing) throw new ApiError(404, "not_found", "Transaction not found.");

  if (data.categoryId !== undefined) await assertCategoriesOwned(userId, [data.categoryId]);

  await db.transaction(async (trx) => {
    await trx
      .update(transactions)
      .set({
        date: data.date ?? existing.date,
        description: data.description ?? existing.description,
        merchant: data.merchant === undefined ? existing.merchant : data.merchant,
        categoryId:
          data.categoryId === undefined ? existing.categoryId : data.categoryId,
        notes: data.notes === undefined ? existing.notes : data.notes,
        status: data.status ?? existing.status,
      })
      .where(eq(transactions.id, id));

    // Keep the single-split case mirrored with the parent.
    if (data.categoryId !== undefined) {
      const splits = await trx.query.transactionSplits.findMany({
        where: eq(transactionSplits.transactionId, id),
      });
      if (splits.length === 1) {
        await trx
          .update(transactionSplits)
          .set({ categoryId: data.categoryId })
          .where(eq(transactionSplits.id, splits[0]!.id));
      }
    }
  });

  if (data.status && data.status !== existing.status) {
    await recomputeAccountBalances(affectedAccounts([existing]));
  }

  await logAudit({
    userId,
    action: "transaction.updated",
    entityType: "transaction",
    entityId: id,
    data: { changed: Object.keys(data) },
  });
}

export async function updateTransaction(
  id: string,
  input: UpdateTransactionInput,
) {
  const user = await requireUser();
  await updateTransactionCore(user.id, id, input);
  revalidateLedger();
}

/**
 * Exclude rows from the ledger. The row is kept for provenance, and the Open
 * Finance sync never brings it back (its upsert skips `rejected` rows).
 */
export async function rejectTransactionsCore(
  userId: string,
  input: { ids: string[] },
) {
  const { ids } = bulkIdsSchema.parse(input);
  const rows = await ownedTransactions(userId, ids);
  if (rows.length === 0) return { rejected: 0 };

  await db
    .update(transactions)
    .set({ status: "rejected" })
    .where(inArray(transactions.id, rows.map((r) => r.id)));

  await recomputeAccountBalances(affectedAccounts(rows));
  await logAudit({
    userId,
    action: "transaction.rejected",
    entityType: "transaction",
    data: { count: rows.length, ids: rows.map((r) => r.id) },
  });
  return { rejected: rows.length };
}

export async function rejectTransactions(input: { ids: string[] }) {
  const user = await requireUser();
  const result = await rejectTransactionsCore(user.id, input);
  if (result.rejected > 0) revalidateLedger();
  return result;
}

/**
 * Put excluded rows back in the ledger. They come back `posted`: since PRD R10
 * every row is final when it lands, and there is no review state to return to.
 * A bank authorization that was still pending comes back `posted` too, and the
 * next sync resets it to whatever the bank reports for it.
 */
export async function restoreTransactionsCore(
  userId: string,
  input: { ids: string[] },
) {
  const { ids } = bulkIdsSchema.parse(input);
  const rows = await ownedTransactions(userId, ids);
  const eligible = rows.filter((r) => r.status === "rejected");
  if (eligible.length === 0) return { restored: 0 };

  await db
    .update(transactions)
    .set({ status: "posted" })
    .where(inArray(transactions.id, eligible.map((r) => r.id)));

  await recomputeAccountBalances(affectedAccounts(eligible));
  return { restored: eligible.length };
}

export async function restoreTransactions(input: { ids: string[] }) {
  const user = await requireUser();
  const result = await restoreTransactionsCore(user.id, input);
  if (result.restored > 0) revalidateLedger();
  return result;
}

export async function bulkCategorizeCore(
  userId: string,
  input: { ids: string[]; categoryId: string },
) {
  const { ids } = bulkIdsSchema.parse({ ids: input.ids });
  await assertCategoriesOwned(userId, [input.categoryId]);
  const rows = await ownedTransactions(userId, ids);
  if (rows.length === 0) return { updated: 0 };
  const rowIds = rows.map((r) => r.id);

  await db.transaction(async (trx) => {
    await trx
      .update(transactions)
      .set({ categoryId: input.categoryId })
      .where(inArray(transactions.id, rowIds));
    // Mirror the category onto single-split rows so split-level reports agree.
    await trx.execute(sql`
      UPDATE ${transactionSplits} s
      SET category_id = ${input.categoryId}
      WHERE s.transaction_id = ANY(${sql.param(rowIds)}::uuid[])
        AND (SELECT COUNT(*) FROM ${transactionSplits} s2 WHERE s2.transaction_id = s.transaction_id) = 1
    `);
  });

  await logAudit({
    userId,
    action: "transaction.bulk_categorized",
    entityType: "transaction",
    data: { count: rows.length, categoryId: input.categoryId },
  });
  return { updated: rows.length };
}

export async function bulkCategorize(input: { ids: string[]; categoryId: string }) {
  const user = await requireUser();
  const result = await bulkCategorizeCore(user.id, input);
  revalidateLedger();
  return result;
}

/** Soft delete. */
export async function deleteTransactionCore(userId: string, id: string) {
  const [existing] = await ownedTransactions(userId, [id]);
  if (!existing) throw new ApiError(404, "not_found", "Transaction not found.");

  await db
    .update(transactions)
    .set({ deletedAt: new Date() })
    .where(eq(transactions.id, id));

  await recomputeAccountBalances(affectedAccounts([existing]));
  await logAudit({
    userId,
    action: "transaction.deleted",
    entityType: "transaction",
    entityId: id,
    data: { description: existing.description },
  });
  return existing;
}

export async function deleteTransaction(id: string) {
  const user = await requireUser();
  await deleteTransactionCore(user.id, id);
  revalidateLedger();
}
