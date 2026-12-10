import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, desc, eq, inArray, isNull, lt } from "drizzle-orm";
import { automationRuleActions, billPayments, bills, db, transactions, users } from "@horizon/db";
import { addDays, addInterval, todayIso } from "@horizon/domain";
import { LEDGER_STATUSES } from "@/modules/transactions/queries";
import { createBillCore, deleteBillCore } from "./mutations";
import { listBillAutoPayTexts } from "./queries";
import { setBillAutoPayCore } from "./autopay";

/**
 * A bill's auto-pay is an automation rule (description contains → link_bill).
 * Pins that saving it settles the occurrence the matching row paid — through
 * `bill_payments` and an advanced due date, not a bare `billId` — exactly once.
 */

let userId: string;
let billId: string;
let payment: typeof transactions.$inferSelect;

beforeAll(async () => {
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, "demo@horizon.local")).limit(1);
  if (!u) throw new Error("seed demo user missing — run pnpm db:seed");
  userId = u.id;

  // The newest unlinked outflow in the ledger stands for the bill's payment.
  const [row] = await db.query.transactions.findMany({
    where: and(
      eq(transactions.userId, userId),
      isNull(transactions.deletedAt),
      isNull(transactions.billId),
      inArray(transactions.status, [...LEDGER_STATUSES]),
      lt(transactions.amountMinor, 0),
    ),
    orderBy: [desc(transactions.date)],
    limit: 1,
  });
  if (!row) throw new Error("demo ledger has no outflow");
  payment = row;

  const bill = await createBillCore(userId, {
    name: `Autopay test ${Date.now()}`,
    direction: "payable",
    expectedAmount: Math.abs(row.amountMinor) / 100,
    currencyCode: row.currencyCode,
    recurrence: "monthly",
    amountStrategy: "fixed",
    nextDueDate: row.date,
    accountId: row.accountId,
  });
  billId = bill.id;
});

afterAll(async () => {
  if (!billId) return;
  await db.delete(billPayments).where(eq(billPayments.billId, billId));
  await db.update(transactions).set({ billId: null }).where(eq(transactions.billId, billId));
  await deleteBillCore(userId, billId);
});

describe("bill auto-pay", () => {
  it("settles the occurrence the matching row paid, and advances the due date", async () => {
    const text = (payment.merchant ?? payment.description).slice(0, 12);
    const { settled } = await setBillAutoPayCore(userId, billId, text.toUpperCase());
    expect(settled).toBe(1);

    const bill = await db.query.bills.findFirst({ where: eq(bills.id, billId) });
    expect(bill!.nextDueDate).toBe(addInterval(payment.date, "monthly"));
    const links = await db.query.billPayments.findMany({ where: eq(billPayments.billId, billId) });
    expect(links).toHaveLength(1);
    // The row it took names the bill and sits in that occurrence's window.
    const paid = await db.query.transactions.findFirst({ where: eq(transactions.id, links[0]!.transactionId) });
    expect(`${paid!.description} ${paid!.merchant ?? ""}`.toLowerCase()).toContain(text.toLowerCase());
    expect(paid!.date >= addDays(payment.date, -15) && paid!.date <= todayIso()).toBe(true);
    expect(paid!.billId).toBe(billId);
    expect(bill!.lastPaidTransactionId).toBe(paid!.id);
    expect((await listBillAutoPayTexts(userId)).get(billId)).toBe(text.toUpperCase());
  });

  it("does nothing more on a second run: the next occurrence has no row yet", async () => {
    const before = await db.query.bills.findFirst({ where: eq(bills.id, billId) });
    // Only when the next due date is far enough ahead for its window to be closed.
    if (addDays(before!.nextDueDate, -15) <= todayIso()) return;
    const { settled } = await setBillAutoPayCore(userId, billId, (payment.merchant ?? payment.description).slice(0, 12));
    expect(settled).toBe(0);
  });

  it("turning it off deletes the rule", async () => {
    await setBillAutoPayCore(userId, billId, "");
    const left = await db.query.automationRuleActions.findMany({
      where: and(eq(automationRuleActions.type, "link_bill"), eq(automationRuleActions.value, billId)),
    });
    expect(left).toHaveLength(0);
  });
});
