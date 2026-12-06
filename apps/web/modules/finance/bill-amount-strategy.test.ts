import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { accounts, billPayments, bills, db, transactions, users } from "@horizon/db";
import { todayIso } from "@horizon/domain";
import { buildUserForecastDetailed } from "./queries";

/**
 * PRD §9.10, scoped to FIXED vs VARIABLE: a fixed bill always projects at its
 * typed amount; a variable one (energy, water — anything that changes each
 * time) prefers the amount of whichever transaction last actually paid it,
 * and only falls back to the typed guess until that history exists.
 */
const stamp = randomUUID();
const userId = `amount_strategy_${stamp}`;

let fixedBillId: string;
let variableWithHistoryId: string;
let variableNoHistoryId: string;
let variableSplitId: string;

beforeAll(async () => {
  await db.insert(users).values({ id: userId, name: "Amount strategy probe", email: `${userId}@horizon.test` });

  await db
    .insert(accounts)
    .values({ userId, name: `Asset ${stamp}`, type: "asset", currencyCode: "BRL", openingBalanceMinor: 100_000, currentBalanceMinor: 100_000 });

  const nextDueDate = todayIso();

  const [fixed] = await db
    .insert(bills)
    .values({
      userId,
      name: "Rent",
      expectedAmountMinor: 100_000,
      currencyCode: "BRL",
      recurrence: "monthly",
      amountStrategy: "fixed",
      nextDueDate,
    })
    .returning({ id: bills.id });
  fixedBillId = fixed!.id;

  const [withHistory] = await db
    .insert(bills)
    .values({
      userId,
      name: "Energy",
      expectedAmountMinor: 25_000, // stale manual guess
      currencyCode: "BRL",
      recurrence: "monthly",
      amountStrategy: "variable",
      nextDueDate,
    })
    .returning({ id: bills.id });
  variableWithHistoryId = withHistory!.id;

  // The real bill that arrived and was actually paid: R$247.30, not the R$250 guess.
  await db.insert(transactions).values({
    userId,
    accountId: (await db.query.accounts.findFirst({ where: eq(accounts.userId, userId) }))!.id,
    type: "expense",
    date: "2026-08-12",
    amountMinor: -24_730,
    currencyCode: "BRL",
    description: "Energy bill",
    billId: variableWithHistoryId,
  });

  const [noHistory] = await db
    .insert(bills)
    .values({
      userId,
      name: "Water",
      expectedAmountMinor: 8_000,
      currencyCode: "BRL",
      recurrence: "monthly",
      amountStrategy: "variable",
      nextDueDate,
    })
    .returning({ id: bills.id });
  variableNoHistoryId = noHistory!.id;

  // Paid in two parts for its latest due date; an older, larger payment must
  // not leak into the sum (PRD R10: payments are recorded per due date).
  const [split] = await db
    .insert(bills)
    .values({
      userId,
      name: "Condo",
      expectedAmountMinor: 50_000,
      currencyCode: "BRL",
      recurrence: "monthly",
      amountStrategy: "variable",
      nextDueDate,
    })
    .returning({ id: bills.id });
  variableSplitId = split!.id;
  const accountId = (await db.query.accounts.findFirst({ where: eq(accounts.userId, userId) }))!.id;
  const rows = await db
    .insert(transactions)
    .values([
      { userId, accountId, type: "expense", status: "posted", date: "2026-07-10", amountMinor: -90_000, currencyCode: "BRL", description: "Condo July", billId: variableSplitId },
      { userId, accountId, type: "expense", status: "posted", date: "2026-08-09", amountMinor: -30_000, currencyCode: "BRL", description: "Condo Aug 1/2", billId: variableSplitId },
      { userId, accountId, type: "expense", status: "posted", date: "2026-08-10", amountMinor: -12_500, currencyCode: "BRL", description: "Condo Aug 2/2", billId: variableSplitId },
    ])
    .returning({ id: transactions.id });
  await db.insert(billPayments).values([
    { userId, billId: variableSplitId, dueDate: "2026-07-10", transactionId: rows[0]!.id },
    { userId, billId: variableSplitId, dueDate: "2026-08-10", transactionId: rows[1]!.id },
    { userId, billId: variableSplitId, dueDate: "2026-08-10", transactionId: rows[2]!.id },
  ]);
});

afterAll(async () => {
  await db.delete(users).where(eq(users.id, userId));
});

describe("bill amount strategy", () => {
  it("projects a fixed bill at its typed amount with HIGH confidence", async () => {
    const { forecast } = await buildUserForecastDetailed(userId, 5);
    const event = forecast.events.find((item) => item.sourceType === "bill" && item.id.includes(fixedBillId));

    expect(event?.amountMinor).toBe(-100_000);
    expect(event?.confidence).toBe("HIGH");
  });

  it("prefers the last actually-paid amount for a variable bill over its stale typed guess", async () => {
    const { forecast } = await buildUserForecastDetailed(userId, 5);
    const event = forecast.events.find((item) => item.sourceType === "bill" && item.id.includes(variableWithHistoryId));

    expect(event?.amountMinor).toBe(-24_730);
    expect(event?.confidence).toBe("MEDIUM");
  });

  it("projects a variable bill paid in parts at the sum of its latest payment", async () => {
    const { forecast } = await buildUserForecastDetailed(userId, 5);
    const event = forecast.events.find((item) => item.sourceType === "bill" && item.id.includes(variableSplitId));

    expect(event?.amountMinor).toBe(-42_500);
    expect(event?.confidence).toBe("MEDIUM");
  });

  it("falls back to the typed guess for a variable bill with no payment history yet, at LOW confidence", async () => {
    const { forecast } = await buildUserForecastDetailed(userId, 5);
    const event = forecast.events.find((item) => item.sourceType === "bill" && item.id.includes(variableNoHistoryId));

    expect(event?.amountMinor).toBe(-8_000);
    expect(event?.confidence).toBe("LOW");
  });
});
