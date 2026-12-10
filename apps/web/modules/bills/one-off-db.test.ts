import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, asc, eq, inArray, isNull, lt, notExists } from "drizzle-orm";
import { billPayments, bills, db, transactions, users } from "@horizon/db";
import { addDays, todayIso } from "@horizon/domain";
import { LEDGER_STATUSES } from "@/modules/transactions/queries";
import { buildUserForecastDetailed } from "@/modules/finance/queries";
import { createBillCore, deleteBillCore, markBillPaidCore, updateBillCore } from "./mutations";
import { listBills } from "./queries";

/**
 * A one-off bill (`recurrence = 'once'`): a single payment due on a known day,
 * there for the forecast until the real row arrives. Pins that it is projected
 * once, and that paying it completes it for good — out of the forecast and off
 * every bill list, its date untouched.
 */

let userId: string;
let billId: string;
let payment: typeof transactions.$inferSelect;
const dueDate = addDays(todayIso(), 5);

beforeAll(async () => {
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, "demo@horizon.local")).limit(1);
  if (!u) throw new Error("seed demo user missing — run pnpm db:seed");
  userId = u.id;
  // The oldest such row: the other bill tests take the newest, and test files
  // run in parallel against the same ledger.
  const [row] = await db
    .select()
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        isNull(transactions.deletedAt),
        isNull(transactions.billId),
        eq(transactions.type, "expense"),
        inArray(transactions.status, [...LEDGER_STATUSES]),
        lt(transactions.amountMinor, 0),
        notExists(db.select().from(billPayments).where(eq(billPayments.transactionId, transactions.id))),
      ),
    )
    .orderBy(asc(transactions.date))
    .limit(1);
  if (!row) throw new Error("demo ledger has no outgoing row");
  payment = row;

  // No account: a card account would fold it into a statement instead of
  // projecting it as its own event, which is not what this pins.
  const bill = await createBillCore(userId, {
    name: `One-off test ${Date.now()}`,
    direction: "payable",
    expectedAmount: 789.01,
    currencyCode: payment.currencyCode,
    recurrence: "once",
    amountStrategy: "fixed",
    nextDueDate: dueDate,
  });
  billId = bill.id;
});

afterAll(async () => {
  if (!billId) return;
  await db.delete(billPayments).where(eq(billPayments.billId, billId));
  await db.update(transactions).set({ billId: null }).where(eq(transactions.billId, billId));
  await deleteBillCore(userId, billId);
});

describe("one-off bill", () => {
  it("is projected exactly once, on its date", async () => {
    const { forecast } = await buildUserForecastDetailed(userId, 120);
    const events = forecast.events.filter((event) => event.logicalKey.includes(billId));
    expect(events).toHaveLength(1);
    expect(events[0]!.expectedAt).toBe(dueDate);
    expect(events[0]!.amountMinor).toBe(-78_901);
  });

  it("is completed by its payment and gone from the forecast and the list", async () => {
    await markBillPaidCore(userId, { billId, transactionIds: [payment.id] });

    const bill = await db.query.bills.findFirst({ where: eq(bills.id, billId) });
    expect(bill).toMatchObject({
      isActive: false,
      completedAt: payment.date,
      nextDueDate: dueDate,
      lastPaidTransactionId: payment.id,
    });

    const { forecast } = await buildUserForecastDetailed(userId, 120);
    expect(forecast.events.filter((event) => event.logicalKey.includes(billId))).toHaveLength(0);
    expect((await listBills(userId)).some(({ bill: listed }) => listed.id === billId)).toBe(false);
  });

  it("stays done: a re-sent payment is a no-op, edits are refused", async () => {
    await expect(markBillPaidCore(userId, { billId, transactionIds: [payment.id] })).resolves.toBeUndefined();
    await expect(updateBillCore(userId, billId, { isActive: true })).rejects.toMatchObject({ code: "bill_completed" });
  });
});
