import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, desc, eq, inArray, isNull, lt, notExists } from "drizzle-orm";
import { billPayments, bills, db, transactions, users } from "@horizon/db";
import { addDays, todayIso } from "@horizon/domain";
import { LEDGER_STATUSES } from "@/modules/transactions/queries";
import { buildUserForecastDetailed } from "@/modules/finance/queries";
import { createBillCore, deleteBillCore, markBillPaidCore, updateBillCore } from "./mutations";
import { listBills } from "./queries";

/**
 * A bill that repeats a set number of times: projected that many times, one
 * taken off by each payment, completed by the last.
 */

let userId: string;
let billId: string;
let payments: Array<typeof transactions.$inferSelect>;
const dueDate = addDays(todayIso(), 5);

const find = () => db.query.bills.findFirst({ where: eq(bills.id, billId) });
const projected = async () => {
  const { forecast } = await buildUserForecastDetailed(userId, 200);
  return forecast.events.filter((event) => event.logicalKey.includes(billId));
};

beforeAll(async () => {
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.email, "demo@horizon.local")).limit(1);
  if (!u) throw new Error("seed demo user missing — run pnpm db:seed");
  userId = u.id;
  // Away from both ends of the ledger: the other bill tests take the newest and
  // the oldest rows, and test files run in parallel.
  payments = await db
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
    .orderBy(desc(transactions.date), transactions.id)
    .offset(20)
    .limit(2);
  if (payments.length < 2) throw new Error("demo ledger has too few outgoing rows");

  const bill = await createBillCore(userId, {
    name: `Counted test ${Date.now()}`,
    direction: "payable",
    expectedAmount: 123.45,
    currencyCode: payments[0]!.currencyCode,
    recurrence: "monthly",
    amountStrategy: "fixed",
    remainingPayments: 2,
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

describe("bill with a set number of payments", () => {
  it("is projected only that many times", async () => {
    expect(await projected()).toHaveLength(2);
  });

  it("keeps everything else when only one field is updated", async () => {
    await updateBillCore(userId, billId, { recurrence: "quarterly" });
    await updateBillCore(userId, billId, { isActive: true });
    expect(await find()).toMatchObject({ recurrence: "quarterly", remainingPayments: 2 });
    await updateBillCore(userId, billId, { recurrence: "monthly" });
  });

  it("takes one off per payment", async () => {
    await markBillPaidCore(userId, { billId, transactionIds: [payments[0]!.id] });
    expect(await find()).toMatchObject({ remainingPayments: 1, isActive: true, completedAt: null });
    expect(await projected()).toHaveLength(1);
  });

  it("is completed by the last one", async () => {
    await markBillPaidCore(userId, { billId, transactionIds: [payments[1]!.id] });
    expect(await find()).toMatchObject({ isActive: false, completedAt: payments[1]!.date });
    expect(await projected()).toHaveLength(0);
    expect((await listBills(userId)).some(({ bill }) => bill.id === billId)).toBe(false);
  });
});
