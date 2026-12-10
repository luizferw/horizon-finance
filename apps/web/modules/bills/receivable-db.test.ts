import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, desc, eq, gt, inArray, isNull, lt } from "drizzle-orm";
import { billPayments, bills, db, transactions, users } from "@horizon/db";
import { addDays, addInterval, todayIso } from "@horizon/domain";
import { LEDGER_STATUSES } from "@/modules/transactions/queries";
import { buildUserForecastDetailed } from "@/modules/finance/queries";
import { createBillCore, deleteBillCore, markBillPaidCore } from "./mutations";

/**
 * A bill can be money to receive (a salary, a freelance invoice). Pins that it
 * is projected as an inflow, and is settled only by an incoming row.
 */

let userId: string;
let billId: string;
let incoming: typeof transactions.$inferSelect;
let outgoing: typeof transactions.$inferSelect;

async function newestUnlinked(sign: "in" | "out") {
  const [row] = await db.query.transactions.findMany({
    where: and(
      eq(transactions.userId, userId),
      isNull(transactions.deletedAt),
      isNull(transactions.billId),
      eq(transactions.type, sign === "in" ? "income" : "expense"),
      inArray(transactions.status, [...LEDGER_STATUSES]),
      sign === "in" ? gt(transactions.amountMinor, 0) : lt(transactions.amountMinor, 0),
    ),
    orderBy: [desc(transactions.date)],
    limit: 1,
  });
  if (!row) throw new Error(`demo ledger has no ${sign} row`);
  return row;
}

beforeAll(async () => {
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, "demo@horizon.local")).limit(1);
  if (!u) throw new Error("seed demo user missing — run pnpm db:seed");
  userId = u.id;
  incoming = await newestUnlinked("in");
  outgoing = await newestUnlinked("out");

  const bill = await createBillCore(userId, {
    name: `Receivable test ${Date.now()}`,
    direction: "receivable",
    expectedAmount: 1234.56,
    currencyCode: incoming.currencyCode,
    recurrence: "monthly",
    amountStrategy: "fixed",
    nextDueDate: addDays(todayIso(), 3),
    accountId: incoming.accountId,
  });
  billId = bill.id;
});

afterAll(async () => {
  if (!billId) return;
  await db.delete(billPayments).where(eq(billPayments.billId, billId));
  await db.update(transactions).set({ billId: null }).where(eq(transactions.billId, billId));
  await deleteBillCore(userId, billId);
});

describe("bill to receive", () => {
  it("is projected as money in on its date", async () => {
    const { forecast } = await buildUserForecastDetailed(userId, 30);
    const events = forecast.events.filter((event) => event.logicalKey.includes(billId));
    expect(events.length).toBeGreaterThan(0);
    expect(events[0]!.amountMinor).toBe(123_456);
    expect(events[0]!.expectedAt).toBe(addDays(todayIso(), 3));
  });

  it("refuses an outgoing row and is settled by an incoming one", async () => {
    await expect(markBillPaidCore(userId, { billId, transactionIds: [outgoing.id] })).rejects.toMatchObject({
      code: "not_a_payment",
    });

    await markBillPaidCore(userId, { billId, transactionIds: [incoming.id] });
    const bill = await db.query.bills.findFirst({ where: eq(bills.id, billId) });
    expect(bill!.lastPaidTransactionId).toBe(incoming.id);
    expect(bill!.nextDueDate).toBe(addInterval(addDays(todayIso(), 3), "monthly"));
  });
});
