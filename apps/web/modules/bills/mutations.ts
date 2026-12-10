"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { automationRuleActions, automationRules, billPayments, bills, db, transactions } from "@horizon/db";
import { advanceOnePeriod, majorToMinor } from "@horizon/domain";
import { requireUser } from "@/lib/session";
import { ApiError } from "@/modules/shared/api";
import { logAudit } from "@/modules/shared/audit";
import {
  assertAccountsOwned,
  assertCategoriesOwned,
} from "@/modules/shared/ownership";
import { LEDGER_STATUSES, listUnlinkedExpenseCandidates } from "@/modules/transactions/queries";
import {
  createBillSchema,
  markBillPaidSchema,
  updateBillSchema,
  type CreateBillInput,
  type MarkBillPaidInput,
  type UpdateBillInput,
} from "./validators";

function revalidateBills() {
  revalidatePath("/plan/bills");
  revalidatePath("/overview");
}

export async function createBillCore(userId: string, input: CreateBillInput) {
  const data = createBillSchema.parse(input);
  await assertAccountsOwned(userId, [data.accountId]);
  await assertCategoriesOwned(userId, [data.categoryId]);

  const [bill] = await db
    .insert(bills)
    .values({
      userId,
      name: data.name,
      direction: data.direction,
      expectedAmountMinor: majorToMinor(data.expectedAmount, data.currencyCode),
      currencyCode: data.currencyCode,
      recurrence: data.recurrence,
      amountStrategy: data.amountStrategy,
      remainingPayments: data.recurrence === "once" ? null : (data.remainingPayments ?? null),
      dueDay: Number(data.nextDueDate.slice(8, 10)),
      nextDueDate: data.nextDueDate,
      accountId: data.accountId ?? null,
      categoryId: data.categoryId ?? null,
      notes: data.notes,
    })
    .returning();

  await logAudit({
    userId,
    action: "bill.created",
    entityType: "bill",
    entityId: bill!.id,
    data: { name: data.name },
  });
  return bill!;
}

export async function createBill(input: CreateBillInput) {
  const user = await requireUser();
  const bill = await createBillCore(user.id, input);
  revalidateBills();
  return bill;
}

export async function updateBillCore(userId: string, billId: string, input: UpdateBillInput) {
  const data = updateBillSchema.parse(input);
  const existing = await db.query.bills.findFirst({
    where: and(eq(bills.id, billId), eq(bills.userId, userId)),
  });
  if (!existing) throw new ApiError(404, "not_found", "Bill not found.");
  // Done for good: resuming or rescheduling it would project a payment already made.
  if (existing.completedAt) {
    throw new ApiError(409, "bill_completed", "That bill was already paid off; create a new one instead.");
  }
  if (data.accountId !== undefined) await assertAccountsOwned(userId, [data.accountId]);
  if (data.categoryId !== undefined) await assertCategoriesOwned(userId, [data.categoryId]);

  const currency = data.currencyCode ?? existing.currencyCode;
  await db
    .update(bills)
    .set({
      name: data.name ?? existing.name,
      direction: data.direction ?? existing.direction,
      expectedAmountMinor:
        data.expectedAmount !== undefined
          ? majorToMinor(data.expectedAmount, currency)
          : existing.expectedAmountMinor,
      recurrence: data.recurrence ?? existing.recurrence,
      amountStrategy: data.amountStrategy ?? existing.amountStrategy,
      remainingPayments:
        (data.recurrence ?? existing.recurrence) === "once"
          ? null
          : data.remainingPayments === undefined
            ? existing.remainingPayments
            : data.remainingPayments,
      nextDueDate: data.nextDueDate ?? existing.nextDueDate,
      dueDay: data.nextDueDate
        ? Number(data.nextDueDate.slice(8, 10))
        : existing.dueDay,
      accountId: data.accountId === undefined ? existing.accountId : data.accountId,
      categoryId:
        data.categoryId === undefined ? existing.categoryId : data.categoryId,
      isActive: data.isActive ?? existing.isActive,
      notes: data.notes ?? existing.notes,
    })
    .where(eq(bills.id, billId));

  await logAudit({
    userId,
    action: "bill.updated",
    entityType: "bill",
    entityId: billId,
    data: { changed: Object.keys(data) },
  });
}

export async function updateBill(billId: string, input: UpdateBillInput) {
  const user = await requireUser();
  await updateBillCore(user.id, billId, input);
  revalidateBills();
}

/**
 * Mark the current due date paid by pointing at the ledger rows that paid it,
 * then advance the due date one period — or, for a one-off bill and for the
 * last of a set number of payments, complete it:
 * it leaves the forecast and the Bills list for good. One or more rows: a bill can be settled
 * in parts. Nothing is ever inserted into `transactions` — only the Open Finance
 * sync creates them (PRD R10) — so a bill whose payment hasn't arrived from the
 * bank yet simply stays open.
 *
 * Each row must be the user's, in the ledger (imported, reviewed or posted),
 * money out, in the bill's currency, and not already a payment of any bill.
 * Re-sending rows that already paid this bill is a no-op, so a double submit
 * can't advance the due date twice.
 */
export async function markBillPaidCore(userId: string, input: MarkBillPaidInput) {
  const data = markBillPaidSchema.parse(input);
  const bill = await db.query.bills.findFirst({
    where: and(eq(bills.id, data.billId), eq(bills.userId, userId)),
  });
  if (!bill) throw new ApiError(404, "not_found", "Bill not found.");

  const rows = await db.query.transactions.findMany({
    where: and(
      inArray(transactions.id, data.transactionIds),
      eq(transactions.userId, userId),
      isNull(transactions.deletedAt),
    ),
    columns: { id: true, date: true, status: true, amountMinor: true, currencyCode: true, billId: true },
  });
  // 404 for another tenant's id too — 403 would confirm it exists.
  if (rows.length !== data.transactionIds.length) {
    throw new ApiError(404, "not_found", "Transaction not found.");
  }

  const existing = await db.query.billPayments.findMany({
    where: inArray(billPayments.transactionId, data.transactionIds),
    columns: { billId: true, transactionId: true },
  });
  if (existing.length === rows.length && existing.every((p) => p.billId === bill.id)) {
    return;
  }
  if (bill.completedAt) {
    throw new ApiError(409, "bill_completed", "That bill was already paid off.");
  }
  if (existing.length > 0) {
    throw new ApiError(
      409,
      "already_paid",
      "One of those transactions is already recorded as a bill payment.",
    );
  }

  for (const tx of rows) {
    // Same rule as the candidate list: only money that is in the ledger can
    // be the payment that settled a bill.
    if (!(LEDGER_STATUSES as readonly string[]).includes(tx.status)) {
      throw new ApiError(
        422,
        "not_in_ledger",
        `That transaction is ${tx.status}, so it doesn't count in your balances yet; approve it first.`,
      );
    }
    if (bill.direction === "receivable" ? tx.amountMinor <= 0 : tx.amountMinor >= 0) {
      throw new ApiError(
        422,
        "not_a_payment",
        bill.direction === "receivable"
          ? "Money to receive is settled by money coming in; that transaction is outgoing."
          : "A bill is paid by money going out; that transaction is incoming.",
      );
    }
    if (tx.currencyCode !== bill.currencyCode) {
      throw new ApiError(
        422,
        "currency_mismatch",
        `That transaction is in ${tx.currencyCode}, but the bill is in ${bill.currencyCode}.`,
      );
    }
    if (tx.billId && tx.billId !== bill.id) {
      throw new ApiError(409, "linked_to_other_bill", "That transaction is already linked to another bill.");
    }
  }

  // The latest row stands for the payment: its date is when the bill was paid.
  const latest = [...rows].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0]!;
  const last = bill.recurrence === "once" || bill.remainingPayments === 1;

  await db.transaction(async (trx) => {
    await trx.insert(billPayments).values(
      rows.map((tx) => ({
        userId,
        billId: bill.id,
        dueDate: bill.nextDueDate,
        transactionId: tx.id,
      })),
    );
    await trx
      .update(transactions)
      .set({ billId: bill.id })
      .where(inArray(transactions.id, data.transactionIds));
    await trx
      .update(bills)
      .set({
        lastPaidDate: latest.date,
        lastPaidTransactionId: latest.id,
        // The last payment keeps its date and completes the bill: inactive
        // keeps it out of every projection and job, completedAt off the list.
        ...(last
          ? { isActive: false, completedAt: latest.date }
          : {
              nextDueDate: advanceOnePeriod(bill),
              remainingPayments: bill.remainingPayments === null ? null : bill.remainingPayments - 1,
            }),
      })
      .where(eq(bills.id, bill.id));
  });

  await logAudit({
    userId,
    action: last ? "bill.completed" : "bill.paid",
    entityType: "bill",
    entityId: bill.id,
    data: { dueDate: bill.nextDueDate, transactionIds: data.transactionIds },
  });
}

export async function markBillPaid(input: MarkBillPaidInput) {
  const user = await requireUser();
  await markBillPaidCore(user.id, input);
  revalidateBills();
}

/** Candidate transactions the "mark paid" dialog offers to link — unlinked
 * expenses on the bill's account. Session-bound
 * wrapper around the `server-only` query so a client component can call it. */
export async function listBillPaymentCandidates(billId: string, limit = 30) {
  const user = await requireUser();
  const bill = await db.query.bills.findFirst({
    where: and(eq(bills.id, billId), eq(bills.userId, user.id)),
  });
  if (!bill) throw new ApiError(404, "not_found", "Bill not found.");
  return listUnlinkedExpenseCandidates(user.id, bill.accountId, limit, bill.direction === "receivable" ? "income" : "expense");
}

export async function deleteBillCore(userId: string, billId: string) {
  const existing = await db.query.bills.findFirst({
    where: and(eq(bills.id, billId), eq(bills.userId, userId)),
  });
  if (!existing) throw new ApiError(404, "not_found", "Bill not found.");
  // Its auto-pay rules would point at nothing; they go with it.
  const autoPay = await db
    .select({ id: automationRuleActions.ruleId })
    .from(automationRuleActions)
    .innerJoin(automationRules, eq(automationRules.id, automationRuleActions.ruleId))
    .where(
      and(
        eq(automationRules.userId, userId),
        eq(automationRuleActions.type, "link_bill"),
        eq(automationRuleActions.value, billId),
      ),
    );
  if (autoPay.length > 0) {
    await db.delete(automationRules).where(inArray(automationRules.id, autoPay.map((row) => row.id)));
  }
  await db.delete(bills).where(eq(bills.id, billId));
  await logAudit({
    userId,
    action: "bill.deleted",
    entityType: "bill",
    entityId: billId,
    data: { name: existing.name },
  });
}

export async function deleteBill(billId: string) {
  const user = await requireUser();
  await deleteBillCore(user.id, billId);
  revalidateBills();
}
